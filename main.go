package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	app "k8s.io/api/apps/v1"
	v "k8s.io/api/core/v1"
	m "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/client-go/dynamic"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/kubernetes/fake"
	"k8s.io/client-go/tools/clientcmd"
	"log"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

type cluster struct {
	mu       sync.Mutex
	k        kubernetes.Interface
	dyn      dynamic.Interface
	name     string
	writable bool
	audit    [][]any
}

func demo(id int) *cluster {
	k := fake.NewSimpleClientset()
	ctx := context.Background()
	n, size, nodes := 32, int32(8), 12
	if id == 1 {
		n, size, nodes = 8, 3, 4
	}
	for i := 0; i < nodes; i++ {
		k.CoreV1().Nodes().Create(ctx, &v.Node{ObjectMeta: m.ObjectMeta{Name: fmt.Sprintf("worker-%02d", i+1)}, Status: v.NodeStatus{Conditions: []v.NodeCondition{{Type: v.NodeReady, Status: v.ConditionTrue}}, NodeInfo: v.NodeSystemInfo{KubeletVersion: "v1.34.1"}}}, m.CreateOptions{})
	}
	for i := 0; i < n; i++ {
		ns := []string{"production", "default", "monitoring", "kube-system"}[i/8]
		if i%8 == 0 {
			k.CoreV1().Namespaces().Create(ctx, &v.Namespace{ObjectMeta: m.ObjectMeta{Name: ns}, Status: v.NamespaceStatus{Phase: v.NamespaceActive}}, m.CreateOptions{})
		}
		name := strings.Fields("payment-api order-service web-frontend inventory-sync redis-cache auth-service gateway user-service")[i%8]
		if i >= 8 {
			name += fmt.Sprint("-", i/8)
		}
		meta := m.ObjectMeta{Name: name, Namespace: ns, ResourceVersion: "1"}
		k.AppsV1().Deployments(ns).Create(ctx, &app.Deployment{ObjectMeta: meta, Spec: app.DeploymentSpec{Replicas: &size}}, m.CreateOptions{})
		if i < 6 {
			k.CoreV1().Services(ns).Create(ctx, &v.Service{ObjectMeta: meta, Spec: v.ServiceSpec{Type: v.ServiceTypeClusterIP, ClusterIP: fmt.Sprint("10.96.0.", 10+i)}}, m.CreateOptions{})
			k.CoreV1().ConfigMaps(ns).Create(ctx, &v.ConfigMap{ObjectMeta: meta, Data: map[string]string{"app.yaml": ""}}, m.CreateOptions{})
			k.CoreV1().PersistentVolumeClaims(ns).Create(ctx, &v.PersistentVolumeClaim{ObjectMeta: meta, Status: v.PersistentVolumeClaimStatus{Phase: v.ClaimBound}}, m.CreateOptions{})
		}
	}
	return &cluster{k: k, name: []string{"prod-cluster", "dev-cluster"}[id], writable: true}
}
func send(w http.ResponseWriter, a any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(a)
}
func (s *cluster) scale(w http.ResponseWriter, r *http.Request) {
	if !s.writable {
		http.Error(w, "只读模式", 403)
		return
	}
	var b struct {
		Replicas *int32
		Version  string
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&b) != nil || b.Replicas == nil || *b.Replicas < 0 || *b.Replicas > 100 || b.Version == "" {
		http.Error(w, "副本数或版本无效", 400)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	ns, name := r.PathValue("ns"), r.PathValue("name")
	d := s.k.AppsV1().Deployments(ns)
	ctx := r.Context()
	var old int32
	var err error
	if s.dyn == nil {
		a, e := d.Get(ctx, name, m.GetOptions{})
		if e != nil || a.ResourceVersion != b.Version {
			http.Error(w, "资源已变更，请刷新", 409)
			return
		}
		old = *a.Spec.Replicas
		a.Spec.Replicas = b.Replicas
		a.ResourceVersion = fmt.Sprint(len(s.audit) + 2)
		_, err = d.Update(ctx, a, m.UpdateOptions{})
	} else {
		a, e := d.GetScale(ctx, name, m.GetOptions{})
		if e != nil {
			http.Error(w, e.Error(), 502)
			return
		}
		if a.ResourceVersion != b.Version {
			http.Error(w, "资源已变更，请刷新", 409)
			return
		}
		old = a.Spec.Replicas
		a.Spec.Replicas = *b.Replicas
		_, err = d.UpdateScale(ctx, name, a, m.UpdateOptions{})
	}
	if err != nil {
		http.Error(w, err.Error(), 409)
		return
	}
	s.audit = append([][]any{{time.Now().Format(time.DateTime), s.name, fmt.Sprintf("%s/%s 副本数 %d → %d", ns, name, old, *b.Replicas)}}, s.audit...)
	send(w, true)
}
func (s *cluster) logs(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	if s.dyn == nil {
		if name == "payment-api-7d-0" {
			send(w, "ERROR database connection refused")
			return
		}
		send(w, "INFO demo container log")
		return
	}
	n, limit := int64(100), int64(65536)
	data, err := s.k.CoreV1().Pods(r.PathValue("ns")).GetLogs(name, &v.PodLogOptions{TailLines: &n, LimitBytes: &limit, Container: r.URL.Query().Get("container")}).DoRaw(r.Context())
	if err != nil {
		http.Error(w, err.Error(), 502)
		return
	}
	send(w, string(data))
}
func (s *cluster) snapshot(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ctx := r.Context()
	c := s.k.CoreV1()
	o := m.ListOptions{}
	var rows [11][][]any
	for i := range rows {
		rows[i] = [][]any{}
	}
	add := func(i int, a ...any) { rows[i] = append(rows[i], a) }
	errors := []string{}
	check := func(e error) bool {
		if e != nil {
			errors = append(errors, e.Error())
		}
		return e == nil
	}
	if l, e := c.Nodes().List(ctx, o); check(e) {
		for _, a := range l.Items {
			ip, ready := "—", "NotReady"
			for _, b := range a.Status.Addresses {
				if b.Type == v.NodeInternalIP {
					ip = b.Address
				}
			}
			for _, b := range a.Status.Conditions {
				if b.Type == v.NodeReady && b.Status == v.ConditionTrue {
					ready = "Ready"
				}
			}
			add(1, a.Name, ip, a.Status.NodeInfo.KubeletVersion, a.Status.Capacity.Cpu().String(), ready)
		}
	}
	counts := map[string]int{}
	if l, e := c.Pods("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			containers := []string{}
			for _, b := range a.Spec.Containers {
				containers = append(containers, b.Name)
			}
			add(4, a.Name, a.Namespace, a.Spec.NodeName, string(a.Status.Phase), containers)
			counts[a.Namespace]++
		}
	}
	if l, e := s.k.AppsV1().Deployments("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			n := int32(1)
			if a.Spec.Replicas != nil {
				n = *a.Spec.Replicas
			}
			ready := a.Status.ReadyReplicas
			if s.dyn == nil {
				ready = n
				for j := int32(0); j < n; j++ {
					phase := "Running"
					pod := fmt.Sprint(a.Name, "-7d-", j)
					if j == 0 && s.name == "prod-cluster" && a.Namespace == "production" {
						reason, msg := "FailedScheduling", "节点可用 CPU 不足"
						phase = "Pending"
						if a.Name == "payment-api" || a.Name == "order-service" {
							phase = "Failed"
							reason = "BackOff"
							msg = "容器启动失败，正在退避重试"
						}
						ready--
						add(8, "Warning", reason, pod, a.Namespace, msg, "模拟事件")
					}
					add(4, pod, a.Namespace, rows[1][int(j)%len(rows[1])][0], phase, []string{"main"})
					counts[a.Namespace]++
				}
			}
			add(3, a.Name, a.Namespace, "Deployment", fmt.Sprintf("%d/%d", ready, n), n, a.ResourceVersion)
		}
	}
	if l, e := c.Namespaces().List(ctx, o); check(e) {
		for _, a := range l.Items {
			add(2, a.Name, counts[a.Name], a.Status.Phase)
		}
	}
	if l, e := c.Services("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			add(5, a.Name, a.Namespace, a.Spec.ClusterIP, a.Spec.Type)
		}
	}
	if l, e := c.ConfigMaps("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			keys := []string{}
			for k := range a.Data {
				keys = append(keys, k)
			}
			sort.Strings(keys)
			add(6, a.Name, a.Namespace, strings.Join(keys, ", "), "ConfigMap")
		}
	}
	if l, e := c.PersistentVolumeClaims("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			add(7, a.Name, a.Namespace, a.Status.Capacity.Storage().String(), a.Status.Phase)
		}
	}
	if l, e := c.Events("").List(ctx, o); check(e) {
		for _, a := range l.Items {
			t := a.LastTimestamp.Time
			if t.IsZero() {
				t = a.CreationTimestamp.Time
			}
			add(8, a.Type, a.Reason, a.InvolvedObject.Name, a.Namespace, a.Message, t.UTC().Format(time.DateTime), a.InvolvedObject.Kind)
		}
	}
	sort.SliceStable(rows[8], func(i, j int) bool { return rows[8][i][5].(string) > rows[8][j][5].(string) })
	for _, a := range rows[8] {
		if a[0] == "Warning" {
			add(9, a...)
		}
	}
	rows[0] = rows[8][:min(5, len(rows[8]))]
	rows[10] = append(rows[10], s.audit...)
	send(w, map[string]any{"rows": rows, "errors": errors})
}
func (s *cluster) git(w http.ResponseWriter, r *http.Request) {
	if s.dyn == nil {
		send(w, []string{})
		return
	}
	l, e := s.dyn.Resource(schema.GroupVersionResource{Group: "argoproj.io", Version: "v1alpha1", Resource: "applications"}).List(r.Context(), m.ListOptions{})
	if e != nil {
		http.Error(w, e.Error(), 502)
		return
	}
	apps := []any{}
	for _, a := range l.Items {
		get := func(path string) string {
			x, _, _ := unstructured.NestedString(a.Object, strings.Split(path, ".")...)
			return x
		}
		resources, _, _ := unstructured.NestedSlice(a.Object, "status", "resources")
		apps = append(apps, map[string]any{"name": a.GetName(), "ns": a.GetNamespace(), "repo": get("spec.source.repoURL"), "target": get("spec.source.targetRevision"), "revision": get("status.sync.revision"), "sync": get("status.sync.status"), "health": get("status.health.status"), "resources": resources})
	}
	send(w, apps)
}
func main() {
	live := flag.Bool("live", false, "use current kubeconfig context")
	write := flag.Bool("write", false, "enable scaling")
	flag.Parse()
	clusters := []*cluster{demo(0), demo(1)}
	if *live {
		loader := clientcmd.NewNonInteractiveDeferredLoadingClientConfig(clientcmd.NewDefaultClientConfigLoadingRules(), &clientcmd.ConfigOverrides{})
		raw, e := loader.RawConfig()
		if e != nil || raw.CurrentContext == "" {
			log.Fatal("no current kubeconfig context")
		}
		cfg, e := loader.ClientConfig()
		if e != nil {
			log.Fatal(e)
		}
		cfg.Timeout = 10 * time.Second
		clusters = []*cluster{{k: kubernetes.NewForConfigOrDie(cfg), dyn: dynamic.NewForConfigOrDie(cfg), name: raw.CurrentContext, writable: *write}}
	}
	mux := http.NewServeMux()
	names := []string{}
	for i, s := range clusters {
		names = append(names, s.name)
		base := fmt.Sprintf("/api/%d/", i)
		mux.HandleFunc("GET "+base+"snapshot", s.snapshot)
		mux.HandleFunc("GET "+base+"git", s.git)
		mux.HandleFunc("GET "+base+"logs/{ns}/{name}", s.logs)
		mux.HandleFunc("POST "+base+"scale/{ns}/{name}", s.scale)
	}
	mux.HandleFunc("GET /api/config", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]any{"names": names, "live": *live, "write": clusters[0].writable})
	})
	mux.Handle("/", http.FileServer(http.Dir("dist")))
	srv := http.Server{Addr: "127.0.0.1:8090", ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != "127.0.0.1:8090" || (r.Method == "POST" && r.Header.Get("Origin") != "http://127.0.0.1:8090") {
			http.Error(w, "forbidden", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		mux.ServeHTTP(w, r)
	})}
	log.Println(srv.Addr)
	log.Fatal(srv.ListenAndServe())
}
