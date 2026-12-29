# KubePilot

Kubernetes 运维平台，包含 React + Vite 前端与独立的 Go / client-go 后端原型。当前使用内存模拟数据，无需 kubeconfig。刷新浏览器会重置修改。趋势图为合成数据，刷新按钮更新模拟指标。扩缩容不会修复模拟故障。

## 岗位调研

选取国内三个岗位样本，结论用于项目选型，不代表招聘市场统计或职位仍在开放。

| 岗位 | 关注能力 | 项目对应方向 |
| --- | --- | --- |
| [智元 云原生研发工程师](https://agirobot.jobs.feishu.cn/socialrecruitment/position/7620005366692825353/detail) | 混合云、集群管理、可观测性、Operator | 集群切换和事件诊断 |
| [卓识基金 Go 开发工程师](https://www.nowcoder.com/jobs/detail/461235) | Go 控制器、资源配额、调度和故障恢复 | Pod 调度失败排查与副本管理 |
| [招商金科 云平台研发工程师](https://www.ruyuejian.com/job/ed37006a-0d81-4f03-8d1e-af4f2d199468) | 多集群、权限、发布回滚、稳定性 | 操作审计，后续增加授权和回滚 |

## 本地演示

运行 npm ci 和 npm run dev，打开 http://127.0.0.1:5173 。安装 Chrome 后，另开终端运行 npm test 验证主要交互。npm run build 生成 dist。

1. 在 prod-cluster 点击第一条 BackOff 事件，进入 Pod 详情，从日志识别数据库连接失败。另选 FailedScheduling 事件，观察调度前没有容器日志的差异。
2. 进入所属工作负载，调整 payment-api 从 8 到 10 副本，检查就绪数、操作审计与总览 Pod 数。此步骤展示容量调整，数据库连接故障仍需单独处理。
3. 切换 dev-cluster，验证集群间数据隔离。资源列表支持搜索和点击行查看详情。

## 后端后续计划

- Go 服务为每个集群建立独立 client-go Clientset 和 SharedInformerFactory，等待缓存同步，通过 Lister 提供资源列表。日志使用 Pods.GetLogs，限制行数与超时。
- 按登录身份和命名空间校验 RBAC，使用 Deployments.GetScale / UpdateScale 提交副本调整，处理资源版本冲突，持久化操作人、目标和结果。
- 接入 metrics-server 获取即时指标，Prometheus 查询历史趋势，Alertmanager 提供真实告警。当前告警仅筛选 Warning 事件。
- 用 fake client 验证异常分支，用 kind 验证权限、扩缩容与滚动发布。后续可增加自定义巡检 CRD 和幂等 Controller。

## GitOps 前端演示

打开 http://127.0.0.1:5173/#gitops ，选择 payment-api。查看资源树及镜像差异，模拟同步到 v1.8.0，再从历史回滚到 v1.7.1。观察 OutOfSync 和 Synced 的变化。同步状态与健康状态独立展示。操作审计在本次页面运行期间有效，模拟版本和历史按集群保存在 sessionStorage 中。此模块独立模拟，不会修改工作负载页面或调用 Argo CD。

当前前端独立运行。仓库另有未联调的 Go 后端原型，暂不依赖该服务。


## Pod 工具

打开 http://127.0.0.1:5173/#pods ，选择 Running 状态的 Pod，查看模拟日志流、输入 help 体验模拟终端，或修改 YAML 镜像版本并预览差异。清单仅保存在当前页面内存中。

## Go API 原型

使用 Go 1.25.5 或更高版本。在项目根目录运行 go test ./... 和 go run . 即可使用 client-go fake 客户端。访问 http://127.0.0.1:8090/api/0/snapshot 查看资源快照。前端仍使用自身模拟数据。

go run . -live 使用本机 kubeconfig 当前上下文，默认只读。额外启用 -write 后允许调整真实 Deployment 副本数。服务仅供本机开发，未实现多用户认证，请勿向公网暴露。
