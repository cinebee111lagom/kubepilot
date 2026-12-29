import { PodTools, tools } from "./PodTools";
import GitOps from "./GitOps";
import { GitBranch } from "lucide-react";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Hexagon,
  Box,
  Boxes,
  LayoutDashboard,
  Server,
  Layers,
  Network,
  Database,
  FileSliders,
  Activity,
  Bell,
  ScrollText,
  PanelLeft,
  ChevronRight,
  RefreshCw,
  TriangleAlert,
  CircleCheck,
  ArrowRight,
  Container,
  Cpu,
  MemoryStick,
  X,
  Search,
  Clock3,
  ChevronsUpDown,
} from "lucide-react";
import "./style.css";
const nav = [
  "集群概览",
  "节点管理",
  "命名空间",
  "工作负载",
  "容器组 Pods",
  "服务与网络",
  "配置管理",
  "存储管理",
  "事件中心",
  "告警管理",
  "操作审计",
  "GitOps 应用",
];
const icons = [
  LayoutDashboard,
  Server,
  Layers,
  Boxes,
  Box,
  Network,
  FileSliders,
  Database,
  Activity,
  Bell,
  ScrollText,
  GitBranch,
];
const colors = ["#326afa", "#12b897", "#9065ef", "#ed992e"];
const names = [
  "payment-api",
  "order-service",
  "web-frontend",
  "inventory-sync",
  "redis-cache",
  "auth-service",
  "gateway",
  "user-service",
];
const ns = ["production", "default", "monitoring", "kube-system"];
const status = ["Running", "Pending", "Failed", "Succeeded"];
function graph(seed, n, end) {
  return Array.from({ length: n }, (_, i) =>
    i === n - 1
      ? end
      : Math.round(
          end +
            6 * Math.sin(i * 0.24 + seed) +
            4 * Math.cos(i * 0.49 + seed) +
            3 * Math.sin(i * 2.34 + seed) +
            2 * Math.cos(i * i + seed),
        ),
  );
}
function Chart({ mini, seed, ends, range }) {
  const [hover, H] = state(null),
    n = mini ? 30 : 91,
    w = mini ? 110 : 620,
    h = mini ? 44 : 180;
  const data = ends.map((v, j) => graph(seed + j * 5, n, v));
  const id = "a" + (mini || "big");
  return (
    <div className={mini ? "mini" : "chart"}>
      {!mini &&
        [100, 75, 50, 25, 0].map((v) => (
          <small key={v} style={{ bottom: v + "%" }}>
            {v}%
          </small>
        ))}
      <svg
        viewBox={"0 0 " + w + " " + h}
        preserveAspectRatio="none"
        onMouseLeave={() => H(null)}
        onMouseMove={(e) => {
          if (!mini)
            H(
              Math.round(
                ((n - 1) * e.nativeEvent.offsetX) / e.currentTarget.clientWidth,
              ),
            );
        }}
      >
        {data.map((a, j) => {
          const c = mini ? colors[mini - 1] : colors[j],
            lo = Math.min(...a),
            hi = Math.max(...a);
          const line = a
            .map(
              (v, i) =>
                (i ? "L" : "M") +
                (i * w) / (n - 1) +
                " " +
                (mini ? 37 - (31 * (v - lo)) / (hi - lo) : h - (v * h) / 100),
            )
            .join("");
          return (
            <g key={j}>
              <linearGradient id={id + j} x2="0" y2="1">
                <stop stopColor={c} stopOpacity=".21" />
                <stop offset="1" stopColor={c} stopOpacity=".01" />
              </linearGradient>
              <path d={line + "V" + h + "H0Z"} fill={"url(#" + id + j + ")"} />
              <path
                d={line}
                stroke={c}
                fill="none"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      {!mini && (
        <>
          <footer>
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>
                {i === 6
                  ? "现在"
                  : "−" +
                    (range === 1
                      ? (6 - i) * 10 + "m"
                      : ((6 - i) * range) / 6 + "h")}
              </span>
            ))}
          </footer>
          {hover != null && (
            <aside
              style={{ left: Math.min(75, (hover * 100) / (n - 1)) + "%" }}
            >
              CPU {data[0][hover]}%<br />
              内存 {data[1][hover]}%
            </aside>
          )}
        </>
      )}
    </div>
  );
}
function App() {
  const [tab, setTab] = state(0),
    [docs, setDocs] = state({});
  const [p, P] = state(
      location.hash === "#gitops" ? 11 : location.hash === "#pods" ? 4 : 0,
    ),
    [cl, C] = state(0),
    [range, R] = state(1),
    [q, Q] = state(""),
    [detail, D] = state(null),
    [collapsed, B] = state(innerWidth < 900),
    [seed, S] = state(1),
    [logs, L] = state([]),
    [sizes, Z] = state({}),
    [filter, F] = state("全部状态");
  function go(i) {
    history.replaceState(
      null,
      "",
      i === 11 ? "#gitops" : i === 4 ? "#pods" : location.pathname,
    );
    P(i);
    Q("");
    F("全部状态");
    setTab(0);
    D(null);
    if (innerWidth < 900) B(true);
  }
  const count = cl ? 4 : 12,
    cpu = (cl ? 21 : 42) + (seed % 4) * 0.6,
    mem = (cl ? 35 : 63) + (seed % 3) * 0.8;
  const apps = Array.from({ length: cl ? 8 : 32 }, (_, i) => [
    names[i % 8] + (i >= 8 ? "-" + Math.floor(i / 8) : ""),
    ns[Math.floor(i / 8)],
    sizes[cl + "-" + i] ?? (cl ? 3 : 8),
    i,
  ]);
  const pods = apps.flatMap(([name, space, num, i]) =>
    Array.from({ length: num }, (_, j) => [
      name + "-7d9c8f-" + (10000 + i * 117 + j * 13).toString(36),
      space,
      "worker-" + String(1 + ((i + j) % count)).padStart(2, "0"),
      status[!cl && j === 0 ? (i < 2 ? 2 : i < 6 ? 1 : i < 8 ? 3 : 0) : 0],
    ]),
  );
  const totals = status.map((s) => pods.filter((r) => r[3] === s).length);
  const events = pods
    .filter((r) => r[3] !== "Succeeded")
    .slice()
    .sort((a, b) => status.indexOf(b[3]) - status.indexOf(a[3]))
    .slice(0, 16)
    .map(([name, space, node, s], i) => [
      s === "Running" ? "Normal" : "Warning",
      s === "Failed"
        ? "BackOff"
        : s === "Pending"
          ? "FailedScheduling"
          : i % 2
            ? "Pulled"
            : "Started",
      name,
      space,
      s === "Failed"
        ? "容器启动失败，正在退避重试"
        : s === "Pending"
          ? "节点可用 CPU 不足"
          : i % 2
            ? "成功拉取容器镜像"
            : "容器启动成功",
      i * 3 + 2 + " 分钟前",
    ]);
  const rows = [
    events.slice(0, 5),
    Array.from({ length: count }, (_, i) => [
      "worker-" + String(i + 1).padStart(2, "0"),
      "10.0." + cl + "." + (10 + i),
      "v1.31.4",
      30 + i * 2 + "%",
      "Ready",
    ]),
    ns.map((s) => [s, pods.filter((a) => a[1] === s).length, "Active"]),
    apps.map(([a, b, c, i]) => [
      a,
      b,
      "Deployment",
      pods.filter((x) => x[0].startsWith(a + "-7d") && x[3] === "Running")
        .length +
        "/" +
        c,
      c,
    ]),
    pods,
    ...["ClusterIP", "ConfigMap", "Bound"].map((v, j) =>
      apps
        .slice(0, 6)
        .map(([a, b], i) => [
          a + ["-svc", "-config", "-pvc"][j],
          b,
          ["10.96.0." + (10 + i) + ":80", "app.yaml", "20 Gi"][j],
          v,
        ]),
    ),
    events,
    events.filter((e) => e[0] === "Warning"),
    logs.filter((l) => l[3] === cl).map((l) => l.slice(0, 3)),
  ];
  const eh = "类型 原因 关联对象 命名空间 事件信息 时间";
  const fields =
    [
      eh,
      "节点名称 内网IP 版本 CPU 状态",
      "名称 Pods 状态",
      "名称 命名空间 类型 就绪/期望 期望副本",
      "名称 命名空间 所在节点 状态",
      "服务名称 命名空间 地址 类型",
      "配置名称 命名空间 键 类型",
      "存储声明 命名空间 容量 状态",
      eh,
      eh,
      "操作时间 操作人 操作内容",
    ][p]?.split(" ") || [];
  const warnings = rows[9].length;
  const visible = (rows[p] || []).filter(
    (r) =>
      r.join(" ").toLowerCase().includes(q.toLowerCase()) &&
      (filter === "全部状态" || filter === r[3]),
  );
  function scale(e) {
    e.preventDefault();
    let i = apps.findIndex((a) => a[0] === detail[0]),
      v = Number(e.target.num.value);
    Z({ ...sizes, [cl + "-" + i]: v });
    L([
      [
        new Date().toLocaleString(),
        "admin",
        detail[0] + " 副本数 " + detail[4] + " → " + v,
        cl,
      ],
      ...logs,
    ]);
    D(null);
  }
  return (
    <div className={collapsed ? "closed" : ""}>
      <nav>
        <strong>
          <Hexagon fill="#306afa" color="#306afa" size={37} />
          <Box className="logo" color="white" size={21} />
          KubePilot
        </strong>
        {nav.map((a, i) => {
          let I = icons[i];
          return (
            <React.Fragment key={a}>
              {[0, 3, 8].includes(i) && (
                <label>
                  {i === 0 ? "集群管理" : i === 3 ? "资源管理" : "监控与运维"}
                </label>
              )}
              <button className={p === i ? "active" : ""} onClick={() => go(i)}>
                <I />
                {a}
                {i === 9 && !!warnings && <b>{warnings}</b>}
              </button>
            </React.Fragment>
          );
        })}
        <div className="version">KubePilot　v0.1.0</div>
      </nav>
      <main>
        <header>
          <button onClick={() => B(!collapsed)}>
            <PanelLeft />
          </button>
          <span>控制台</span>
          <ChevronRight size={14} />
          {nav[p]}
          <em />
          <mark>演示模式</mark>
          <button onClick={() => go(9)}>
            <Bell />
            {!!warnings && <i />}
          </button>
          <b className="avatar">A</b> admin
        </header>
        <article>
          <section>
            <h1>{nav[p]}</h1>
            <em />
            <div className="select">
              <Layers size={16} />
              <select
                value={cl}
                onChange={(e) => {
                  C(+e.target.value);
                  go(p);
                }}
              >
                <option value="0">prod-cluster</option>
                <option value="1">dev-cluster</option>
              </select>
            </div>
            <button className="refresh" onClick={() => S(seed + 1)}>
              <RefreshCw key={seed} />
              刷新
            </button>
          </section>
          {!p && (
            <>
              <div className="cards">
                {["节点总数", "Pod 总数", "CPU 使用率", "内存使用率"].map(
                  (a, i) => {
                    let I = [Server, Box, Cpu, MemoryStick][i];
                    return (
                      <div
                        className="card"
                        key={a}
                        style={{ "--c": colors[i] }}
                      >
                        <section>
                          <I />
                          {a}
                        </section>
                        <strong>
                          {
                            [
                              count,
                              pods.length,
                              cpu.toFixed(1) + "%",
                              mem.toFixed(1) + "%",
                            ][i]
                          }
                        </strong>
                        <Chart mini={i + 1} seed={seed + i * 4} ends={[42]} />
                        <small>
                          {
                            [
                              count + " / " + count + " 就绪",
                              totals[0] + " 运行中",
                              (cpu * count * 0.16).toFixed(1) +
                                " / " +
                                count * 16 +
                                " 核",
                              (mem * count * 0.64).toFixed(1) +
                                " / " +
                                count * 64 +
                                " GiB",
                            ][i]
                          }
                        </small>
                      </div>
                    );
                  },
                )}
              </div>
              <div className="charts">
                <div className="panel">
                  <section>
                    <h3>资源使用趋势</h3>
                    <em />
                    <select value={range} onChange={(e) => R(+e.target.value)}>
                      {[1, 6, 24].map((t) => (
                        <option key={t} value={t}>
                          近 {t} 小时
                        </option>
                      ))}
                    </select>
                  </section>
                  <p>
                    <u />
                    CPU 使用率　 <u style={{ background: colors[1] }} />
                    内存使用率
                  </p>
                  <Chart seed={seed + range} ends={[cpu, mem]} range={range} />
                </div>
                <div className="panel">
                  <section>
                    <h3>Pod 状态分布</h3>
                    <em />
                    <button onClick={() => go(4)}>
                      <ArrowRight />
                    </button>
                  </section>
                  <div className="distribution">
                    <div className="ring">
                      <svg viewBox="0 0 120 120">
                        {totals.map((t, i) => (
                          <circle
                            key={i}
                            cx="60"
                            cy="60"
                            r="51"
                            fill="none"
                            stroke={
                              ["#326afa", "#f6ae36", "#f3656b", "#15b999"][i]
                            }
                            strokeWidth="11"
                            pathLength="100"
                            strokeDasharray={
                              (t * 100) / Math.max(1, pods.length) + " 100"
                            }
                            strokeDashoffset={
                              (-totals.slice(0, i).reduce((a, b) => a + b, 0) *
                                100) /
                              Math.max(1, pods.length)
                            }
                          />
                        ))}
                      </svg>
                      <strong>{pods.length}</strong>
                      <small>Pod 总数</small>
                    </div>
                    <div>
                      {status.map((s, i) => (
                        <button
                          key={s}
                          onClick={() => {
                            go(4);
                            F(s);
                          }}
                        >
                          <u
                            style={{
                              background: [
                                "#326afa",
                                "#f6ae36",
                                "#f3656b",
                                "#15b999",
                              ][i],
                            }}
                          />
                          {s}
                          <em />
                          <strong>{totals[i]}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
          {p === 11 ? (
            <GitOps
              key={cl}
              cl={cl}
              record={(msg) =>
                L([[new Date().toLocaleString(), "admin", msg, cl], ...logs])
              }
            />
          ) : (
            <div className="panel table">
              <section>
                <h3>{p ? nav[p] + " (" + visible.length + ")" : "最近事件"}</h3>
                <em />
                {!p ? (
                  <button className="link" onClick={() => go(8)}>
                    查看全部
                    <ArrowRight />
                  </button>
                ) : (
                  <>
                    {p === 4 && (
                      <select
                        value={filter}
                        onChange={(e) => F(e.target.value)}
                      >
                        {["全部状态", ...status].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    )}
                    <input
                      placeholder="搜索资源或内容"
                      value={q}
                      onChange={(e) => Q(e.target.value)}
                    />
                  </>
                )}
              </section>
              <div style={{ overflow: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      {fields.map((v) => (
                        <th key={v}>{v}</th>
                      ))}
                      {p === 4 && <th>操作</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r, i) => (
                      <tr
                        key={i}
                        onClick={() => {
                          setTab(0);
                          D(r);
                        }}
                      >
                        {r.map((v, j) => (
                          <td key={j}>
                            {[
                              "Warning",
                              "Normal",
                              "Running",
                              "Failed",
                              "Pending",
                              "Ready",
                            ].includes(v) ? (
                              <mark
                                className={
                                  ["Warning", "Failed", "Pending"].includes(v)
                                    ? "warn"
                                    : "ok"
                                }
                              >
                                {["Warning", "Failed", "Pending"].includes(
                                  v,
                                ) ? (
                                  <TriangleAlert />
                                ) : (
                                  <CircleCheck />
                                )}
                                {v}
                              </mark>
                            ) : j === (fields.length === 6 ? 2 : 0) ? (
                              <span className="link">{v}</span>
                            ) : (
                              v
                            )}
                          </td>
                        ))}
                        {p === 4 && (
                          <td>
                            <div className="podActions">
                              {tools.map((name, i) => (
                                <button
                                  key={name}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setTab(i);
                                    D(r);
                                  }}
                                >
                                  {name}
                                </button>
                              ))}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!visible.length && <center>暂无记录</center>}
              </div>
            </div>
          )}
        </article>
      </main>
      {detail && (
        <div className="shade" onClick={() => D(null)}>
          <div
            className={p === 4 ? "drawer podPanel" : "drawer"}
            onClick={(e) => e.stopPropagation()}
          >
            <section>
              <h3>
                {p === 4
                  ? "Pod 详情 · 演示模式"
                  : p === 3
                    ? "工作负载详情"
                    : "详情"}
              </h3>
              <em />
              <button onClick={() => D(null)}>
                <X />
              </button>
            </section>
            {fields.map((f, i) => (
              <p key={f}>
                {f}　<strong>{detail[i]}</strong>
              </p>
            ))}
            {fields.length === 6 && (
              <button
                className="primary"
                onClick={() => {
                  go(4);
                  Q(detail[2]);
                  D(pods.find((a) => a[0] === detail[2]));
                }}
              >
                查看 Pod 详情
              </button>
            )}
            {p === 4 && (
              <>
                <PodTools
                  pod={detail}
                  tab={tab}
                  setTab={setTab}
                  saved={docs[cl + detail[0]]}
                  save={(text) => {
                    setDocs({ ...docs, [cl + detail[0]]: text });
                    L([
                      [
                        new Date().toLocaleString(),
                        "admin",
                        "保存 Pod YAML " + detail[1] + "/" + detail[0],
                        cl,
                      ],
                      ...logs,
                    ]);
                  }}
                />
                <button
                  className="primary"
                  onClick={() => {
                    go(3);
                    Q(detail[0].split("-7d")[0]);
                    D(rows[3].find((r) => r[0] === detail[0].split("-7d")[0]));
                  }}
                >
                  管理所属工作负载
                </button>
              </>
            )}
            {p === 3 && (
              <form onSubmit={scale}>
                <h3>调整副本数</h3>
                <input
                  name="num"
                  type="number"
                  min="0"
                  max="100"
                  required
                  defaultValue={detail[4]}
                />
                <button className="primary">确认调整</button>
                <p>仅修改当前页面的模拟数据。</p>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
