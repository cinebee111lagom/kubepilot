import React, { useState, useEffect, useRef } from "react";
import { parse, stringify } from "yaml";
import { diffLines } from "diff";
import {
  Terminal,
  ScrollText,
  FileCode,
  Pause,
  Play,
  Download,
  RotateCcw,
} from "lucide-react";
import "./pod.css";

const now = () => new Date().toISOString().slice(11, 23);
function Logs({ pod, container }) {
  const running = pod[3] === "Running";
  const [paused, pause] = useState(false),
    [follow, setFollow] = useState(true),
    [q, search] = useState(""),
    [level, setLevel] = useState("");
  const [lines, setLines] = useState(() =>
    ({
      Running: [
        "INFO Listening on :8080",
        "INFO GET /healthz 200",
        "WARN upstream latency 218ms",
      ],
      Failed: [
        "ERROR database connection refused",
        "FATAL initialization failed (exit 1)",
      ],
      Pending: [],
      Succeeded: ["INFO Job completed"],
    })[pod[3]].map((x) => now() + " " + x),
  );
  const box = useRef();
  useEffect(() => {
    if (!running || paused) return;
    const timer = setInterval(() => {
      const n = Date.now() % 17;
      const text =
        n === 0
          ? "ERROR upstream timeout"
          : n < 4
            ? "WARN request latency 310ms"
            : "INFO GET " +
              (container === "proxy" ? "/upstream" : "/healthz") +
              " 200 " +
              n +
              "ms";
      setLines((old) => [...old.slice(-499), now() + " " + text]);
    }, 1200);
    return () => clearInterval(timer);
  }, [running, paused, container]);
  const shown = lines.filter(
    (l) => l.includes(level) && l.toLowerCase().includes(q.toLowerCase()),
  );
  useEffect(() => {
    if (follow) box.current.scrollTop = box.current.scrollHeight;
  }, [lines, follow, q, level]);
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([shown.join("\n")], { type: "text/plain" }),
    );
    a.download = pod[0] + "-" + container + ".log";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <section className="ptBar">
        <input
          placeholder="搜索日志"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="日志级别"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">全部级别</option>
          {["INFO", "WARN", "ERROR", "FATAL"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <em />
        {running && (
          <button onClick={() => pause(!paused)}>
            {paused ? <Play /> : <Pause />}
            {paused ? "继续" : "暂停"}
          </button>
        )}
        <button disabled={!shown.length} onClick={download}>
          <Download />
          下载
        </button>
      </section>
      <div ref={box} className="screen logScreen">
        {shown.map((l, i) => (
          <div key={i} className={l.split(" ")[1]}>
            {l}
          </div>
        ))}
        {!shown.length &&
          (pod[3] === "Pending" ? "等待调度，暂无日志" : "无匹配日志")}
      </div>
      <section className="ptBar">
        <small>
          {running ? (paused ? "已暂停" : "模拟流接收中") : "历史日志"} ·{" "}
          {shown.length} 行 · UTC
        </small>
        <em />
        <label>
          <input
            type="checkbox"
            checked={follow}
            onChange={(e) => setFollow(e.target.checked)}
          />
          自动滚动
        </label>
      </section>
    </>
  );
}
function Shell({ pod, container }) {
  const [output, set] = useState([
      "模拟终端 · 输入 help 查看命令，↑ ↓ 浏览历史",
    ]),
    [cmd, type] = useState(""),
    [connected, connect] = useState(true);
  const history = useRef([]),
    cursor = useRef(0),
    input = useRef(),
    box = useRef();
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [output]);
  if (pod[3] !== "Running")
    return (
      <center>
        当前 Pod 为 {pod[3]}，请选择 Running 状态的 Pod 打开终端。
      </center>
    );
  if (!connected)
    return (
      <button className="primary" onClick={() => connect(true)}>
        重新连接
      </button>
    );
  const prompt = "app@" + pod[0] + ":/app $ ";
  function run(e) {
    e.preventDefault();
    const c = cmd.trim();
    if (!c) return;
    history.current.push(c);
    cursor.current = history.current.length;
    type("");
    if (c === "clear") return set([]);
    if (c === "exit") return connect(false);
    const commands = {
      help: "pwd  ls  hostname  whoami  env  date  echo  cat /etc/os-release  curl localhost:8080/healthz  clear  exit",
      pwd: "/app",
      ls: "bin  config  server",
      hostname: pod[0],
      whoami: "app",
      env:
        "HOSTNAME=" +
        pod[0] +
        "\nNAMESPACE=" +
        pod[1] +
        "\nCONTAINER=" +
        container,
      date: new Date().toISOString(),
      "cat /etc/os-release": 'NAME="Alpine Linux"',
      "curl localhost:8080/healthz": '{"status":"ok"}',
    };
    const answer = c.startsWith("echo ")
      ? c.slice(5)
      : Object.hasOwn(commands, c)
        ? commands[c]
        : "模拟终端不支持此命令，请输入 help";
    set([...output.slice(-198), prompt + c, answer]);
  }
  return (
    <div className="screen" ref={box} onClick={() => input.current.focus()}>
      {output.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
      <form onSubmit={run}>
        <span>{prompt}</span>
        <input
          autoFocus
          ref={input}
          aria-label="终端命令"
          autoComplete="off"
          spellCheck={false}
          value={cmd}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.ctrlKey && e.key === "c") {
              type("");
              return;
            }
            if (["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              cursor.current = Math.max(
                0,
                Math.min(
                  history.current.length,
                  cursor.current + (e.key === "ArrowUp" ? -1 : 1),
                ),
              );
              type(history.current[cursor.current] || "");
            }
          }}
        />
      </form>
    </div>
  );
}
function Editor({ pod, source, save }) {
  const [draft, edit] = useState(source),
    [preview, show] = useState(false),
    [message, msg] = useState("");
  function change(text) {
    edit(text);
    msg("");
    show(false);
  }
  function validate(format) {
    try {
      const doc = parse(draft, { maxAliasCount: 0 });
      if (
        doc?.apiVersion !== "v1" ||
        doc.kind !== "Pod" ||
        doc.metadata?.name !== pod[0] ||
        doc.metadata?.namespace !== pod[1]
      )
        throw Error("请保留 Pod 类型、版本、名称和命名空间");
      const list = doc.spec?.containers;
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.some(
          (c) =>
            typeof c?.name !== "string" ||
            !c.name.trim() ||
            typeof c.image !== "string" ||
            !c.image.trim(),
        ) ||
        new Set(list.map((c) => c.name)).size !== list.length
      )
        throw Error("容器需有唯一名称和非空镜像");
      if (format) change(stringify(doc));
      else show(true);
      msg("基础校验通过");
    } catch (e) {
      msg("校验失败 · " + e.message);
    }
  }
  return (
    <>
      <section className="ptBar">
        <button onClick={() => validate(true)}>格式化</button>
        <button onClick={() => change(source)}>
          <RotateCcw />
          重置
        </button>
        <em />
        {preview ? (
          <>
            <button onClick={() => show(false)}>继续编辑</button>
            <button
              className="primary"
              onClick={() => {
                save(draft);
                show(false);
                msg("已保存至页面演示数据");
              }}
            >
              确认保存
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={draft === source}
            onClick={() => validate(false)}
          >
            校验并预览
          </button>
        )}
      </section>
      {preview ? (
        <div className="screen">
          {diffLines(source, draft).map((d, i) => (
            <div
              key={i}
              className={d.added ? "added" : d.removed ? "ERROR" : ""}
            >
              {d.value
                .trimEnd()
                .split("\n")
                .map((l) => (d.added ? "+ " : d.removed ? "− " : "  ") + l)
                .join("\n")}
            </div>
          ))}
        </div>
      ) : (
        <textarea
          className="screen"
          aria-label="Pod YAML"
          spellCheck={false}
          maxLength={32768}
          value={draft}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              const t = e.target;
              t.setRangeText("  ", t.selectionStart, t.selectionEnd, "end");
              change(t.value);
            }
          }}
        />
      )}
      <div role="status" className="ptNote">
        {message || "仅保存模拟清单，关闭详情或切换工具将丢弃未保存的更改。"}
      </div>
    </>
  );
}
export const tools = ["实时日志", "Web 终端", "YAML 编辑"];
export function PodTools({ pod, tab, setTab, saved, save }) {
  const initial = stringify({
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name: pod[0], namespace: pod[1] },
    spec: {
      containers: [
        {
          name: "main",
          image: "registry.example.com/" + pod[0].split("-7d")[0] + ":1.7.1",
        },
        { name: "proxy", image: "nginx:1.27" },
      ],
    },
  });
  const source = saved || initial;
  const containers = parse(source).spec.containers.map((c) => c.name);
  const [chosen, choose] = useState("main");
  const container = containers.includes(chosen) ? chosen : containers[0];
  return (
    <div className="podTools">
      <section className="ptBar">
        {tools.map((t, i) => {
          const Icon = [ScrollText, Terminal, FileCode][i];
          return (
            <button
              key={t}
              className={tab === i ? "active" : ""}
              onClick={() => setTab(i)}
            >
              <Icon />
              {t}
            </button>
          );
        })}
        <em />
        {tab !== 2 && (
          <select
            aria-label="容器"
            value={container}
            onChange={(e) => choose(e.target.value)}
          >
            {containers.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
      </section>
      {tab === 0 ? (
        <Logs key={container} pod={pod} container={container} />
      ) : tab === 1 ? (
        <Shell key={container} pod={pod} container={container} />
      ) : (
        <Editor pod={pod} source={source} save={save} />
      )}
    </div>
  );
}
