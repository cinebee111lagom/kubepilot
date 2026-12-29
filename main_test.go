package main

import (
	"k8s.io/client-go/kubernetes/fake"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestScale(t *testing.T) {
	_ = fake.NewSimpleClientset()
	s := demo(0)
	for _, tt := range []struct {
		body string
		code int
	}{
		{`{"replicas":-1,"version":"1"}`, 400},
		{`{"replicas":10,"version":"1"}`, 200},
		{`{"replicas":2,"version":"1"}`, 409},
	} {
		r := httptest.NewRequest("POST", "/scale/production/payment-api", strings.NewReader(tt.body))
		r.SetPathValue("ns", "production")
		r.SetPathValue("name", "payment-api")
		w := httptest.NewRecorder()
		s.scale(w, r)
		if w.Code != tt.code {
			t.Fatalf("%s: %d %s", tt.body, w.Code, w.Body.String())
		}
	}
}
