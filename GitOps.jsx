import React, { useState } from "react";
import {
  GitBranch,
  GitCommitHorizontal,
  Boxes,
  ArrowLeft,
  RefreshCw,
  History,
  Network,
  Box,
  FileSliders,
  Server,
  ChevronRight,
  GitCompare,
  Undo2,
  ArrowRight,
} from "lucide-react";
import "./gitops.css";
const releases = ["1.6.2", "1.7.0", "1.7.1", "1.8.0"];
const sha = ["e21dda1", "7ac210f", "29a6bc0", "fb56c23"];
const tabs = ["资源树", "差异对比", "部署历史"];
function initial(cl) {
  return [
    "payment-api",
    "order-service",
    "web-frontend",
    "inventory-sync",
    "redis-cache",
    "gateway",
  ].map((name, i) => {
    const rev = i % 3 === 0 ? 2 : 3;
    return {
      name,
      ns: cl ? "default" : "production",
      rev,
      health: i === 1 && !cl ? "Degraded" : "Healthy",
      history: Array.from({ length: rev + 1 }, (_, j) => ({
        rev: rev - j,
        action: "同步",
        time: j + 1 + " 天前",
      })),
    };
  });
}
function Badge({ value }) {
  return (
    <mark
      className={
        value === "Degraded" ? "bad" : value === "OutOfSync" ? "warn" : "ok"
      }
    >
      ●　{value}
    </mark>
  );
}
export default function GitOps({ cl, record }) {
  const key = "kubepilot-git-" + cl;
  const [apps, setApps] = useState(
    () => JSON.parse(sessionStorage.getItem(key) || "null") || initial(cl),
  );
  const [selected, select] = useState(""),
    [query, search] = useState(""),
    [filter, setFilter] = useState("全部应用"),
    [tab, setTab] = useState(0),
    [pending, confirm] = useState(null),
    [node, setNode] = useState(1);
  const a = apps.find((x) => x.name === selected);
  const sync = (x) => (x.rev === 3 ? "Synced" : "OutOfSync");
  const repo = "git.example.com/platform/manifests";
  const branch = cl ? "develop" : "main";
  function apply() {
    const action = pending === 3 ? "同步" : "回滚";
    const next = apps.map((x) =>
      x !== a
        ? x
        : {
            ...x,
            rev: pending,
            history: [
              { rev: pending, time: new Date().toLocaleString(), action },
              ...x.history,
            ],
          },
    );
    sessionStorage.setItem(key, JSON.stringify(next));
    setApps(next);
    record(action + " " + a.name + " → " + sha[pending]);
    confirm(null);
    setTab(2);
  }
  if (!a)
    return (
      <div className="git">
        <section className="gitTools">
          <GitBranch size={18} /> GitOps 应用 <em />
          <input
            placeholder="搜索应用或命名空间"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["全部应用", "OutOfSync", "Synced", "Degraded", "Healthy"].map(
              (f) => (
                <option key={f}>{f}</option>
              ),
            )}
          </select>
        </section>
        <div className="appGrid">
          {apps
            .filter(
              (x) =>
                (x.name + " " + x.ns).includes(query.toLowerCase()) &&
                ["全部应用", sync(x), x.health].includes(filter),
            )
            .map((x) => (
              <button
                key={x.name}
                className="panel appBox"
                onClick={() => {
                  select(x.name);
                  setTab(0);
                  setNode(1);
                }}
              >
                <section>
                  <Boxes color="#326afa" />
                  <h3>{x.name}</h3>
                  <em />
                  <ChevronRight />
                </section>
                <section>
                  <Badge value={sync(x)} />
                  <Badge value={x.health} />
                </section>
                <section>
                  <GitBranch />
                  {branch} / {x.name}
                </section>
                <section>
                  <Server />
                  {cl ? "dev" : "prod"}-cluster · {x.ns}
                </section>
                <section className="commit">
                  <GitCommitHorizontal />
                  {sha[x.rev]}
                  <em />v{releases[x.rev]}
                </section>
              </button>
            ))}
        </div>
        <p>
          演示模式 · Git
          仓库与发布历史均为模拟数据，操作仅在当前浏览器标签页生效。
        </p>
      </div>
    );
  const resources = [
    ["Application", a.name, Boxes],
    ["Deployment", a.name, Server],
    ["Service", a.name, Network],
    ["ConfigMap", a.name + "-config", FileSliders],
    ["ReplicaSet", a.name + "-" + sha[a.rev], Boxes],
    ...["a", "b", "c"].map((k) => [
      "Pod",
      a.name + "-" + sha[a.rev] + "-" + k,
      Box,
    ]),
  ];
  function tile(i) {
    const [kind, name, I] = resources[i];
    return (
      <button
        key={i}
        className={node === i ? "active" : ""}
        onClick={() => setNode(i)}
      >
        <I />
        <div>
          <small>{kind}</small>
          <br />
          {name}
        </div>
        <em />
        <span
          style={{
            color:
              a.health === "Degraded" && [0, 1, 4, 5].includes(i)
                ? "#e04a51"
                : "#11af87",
          }}
        >
          ●
        </span>
      </button>
    );
  }
  return (
    <div className="git">
      <button onClick={() => select("")}>
        <ArrowLeft />
        返回应用列表
      </button>
      <div className="panel gitHead">
        <section>
          <h2>{a.name}</h2>
          <Badge value={sync(a)} />
          <Badge value={a.health} />
          <em />
          <button
            className="primary"
            disabled={a.rev === 3}
            onClick={() => confirm(3)}
          >
            同步应用
          </button>
        </section>
        <p>
          {repo} / {branch} / {a.name}　 ·　命名空间 {a.ns}
        </p>
        <section>
          当前版本 <code>{sha[a.rev]}</code>
          <ArrowRight size={16} /> Git 目标 <code>{sha[3]}</code>
        </section>
      </div>
      <div className="panel">
        <section className="gitTabs">
          {tabs.map((t, i) => {
            const I = [Network, GitCompare, History][i];
            return (
              <button
                key={t}
                className={tab === i ? "active" : ""}
                onClick={() => setTab(i)}
              >
                <I />
                {t}
              </button>
            );
          })}
        </section>
        {tab === 0 && (
          <>
            <div style={{ overflowX: "auto" }}>
              <div className="tree">
                <div>{tile(0)}</div>
                <div>
                  {tile(1)}
                  {tile(2)}
                  {tile(3)}
                </div>
                <div>{tile(4)}</div>
                <div>
                  {tile(5)}
                  {tile(6)}
                  {tile(7)}
                </div>
              </div>
            </div>
            <p>
              {resources[node][0]}　/　{resources[node][1]}　·　{a.ns}
            </p>
            <pre>
              {"kind: " +
                resources[node][0] +
                "\nmetadata:\n  name: " +
                resources[node][1] +
                "\n  namespace: " +
                a.ns +
                (node === 1
                  ? "\nspec:\n  replicas: 3\n  template:\n    spec:\n      containers:\n        - name: " +
                    a.name +
                    "\n          image: registry.example.com/" +
                    a.name +
                    ":" +
                    releases[a.rev]
                  : "")}
            </pre>
          </>
        )}
        {tab === 1 &&
          (a.rev === 3 ? (
            <center>当前部署与 Git 目标版本一致</center>
          ) : (
            <>
              <p>
                Deployment / {a.name}　·　spec.template.spec.containers[0].image
              </p>
              <div className="diff">
                {[a.rev, 3].map((v, i) => (
                  <div key={v}>
                    <strong>
                      {i ? "Git 目标" : "当前部署"} · {sha[v]}
                    </strong>
                    <pre>
                      {i ? "+" : "−"} image: registry.example.com/{a.name}:
                      {releases[v]}
                    </pre>
                  </div>
                ))}
              </div>
            </>
          ))}
        {tab === 2 && (
          <div style={{ overflow: "auto" }}>
            <table>
              <thead>
                <tr>
                  {["部署时间", "操作", "提交", "镜像版本", ""].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.history.map((h, i) => (
                  <tr key={i}>
                    <td>{h.time}</td>
                    <td>{h.action}</td>
                    <td>{sha[h.rev]}</td>
                    <td>v{releases[h.rev]}</td>
                    <td>
                      {i === 0
                        ? "当前版本"
                        : h.rev !== a.rev && (
                            <button
                              className="link"
                              onClick={() => confirm(h.rev)}
                            >
                              <Undo2 />
                              回滚
                            </button>
                          )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {pending !== null && (
        <div className="shade gitModal">
          <div className="panel" role="dialog">
            <h3>确认模拟{pending === 3 ? "同步" : "回滚"}</h3>
            <p>
              {a.ns} / {a.name}
            </p>
            <strong>
              v{releases[a.rev]} → v{releases[pending]}
            </strong>
            <p>仅更新演示应用和部署历史，不会修改 Git 仓库或集群。</p>
            <section>
              <em />
              <button onClick={() => confirm(null)}>取消</button>
              <button className="primary" onClick={apply}>
                确认执行
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
