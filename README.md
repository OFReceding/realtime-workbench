# 实时工作台

一个面向实时会议、面试、答辩和题目解答的桌面工作台。它持续转写对方发言，左侧显示实时字幕，右侧按用户设定的常驻任务和回答策略生成翻译、回复建议或其他结果。

## 主要功能

- **双向流式转写**：豆包 ASR 2.0、FunASR、Whisper 和 OpenAI-compatible ASR。
- **实时字幕**：稳定前缀、临时结果修正、去重和最终定稿。
- **逐段常驻任务**：可为每段转写执行翻译、总结、提取要点或其他自定义指令。
- **智能回答**：自动执行、先询问、关闭三种模式，任务进行中也可以切换。
- **统一回答策略**：面试回答、会议助手、题目解答和完全自定义。
- **上下文控制**：可分别启用简历、岗位描述、知识库、上一轮回答和本人发言。
- **对话历史**：支持新任务、继续历史任务和在窗口内管理记录。
- **双栏悬浮窗**：实时转写与常驻结果、智能回答和临时提问集中在一个便携窗口中。
- **截图与题干**：支持自由框选截图，也可输入文字、上传图片或两者一起提交。
- **本地知识库**：回答可引用本地资料。

## 启动

Windows 下直接运行项目根目录的：

```text
RealtimeWorkbench.exe
```

也可以从命令行启动：

```powershell
python start.py
```

首次从源码部署时，需要准备 Python 3.10+、Node.js 18+，并安装依赖：

```powershell
pip install -r requirements.txt
cd frontend
npm install
npm run build
cd ..\desktop
npm install
```

随后回到项目根目录，运行 `python start.py` 或 `RealtimeWorkbench.exe`。

## 配置

API Key、模型地址和语音引擎配置通过应用设置页填写。

- 本地配置文件为 `backend/config.json`，已被 `.gitignore` 排除。
- 可参考 `backend/config.example.json` 了解字段。
- API Key、Resource ID 和模型配置不会随仓库上传。
- 对话数据库、上传的简历、日志和知识库资料同样不会提交。

## 本地模型

Whisper 和 FunASR 模型缓存在用户目录，项目目录只保存代码和配置。

- Whisper 通常缓存到 `%USERPROFILE%\.cache\huggingface`。
- FunASR 通常缓存到 `%USERPROFILE%\.cache\modelscope`。

这些模型可以在多个项目间复用，首次加载时需要下载。

## 设置结构

设置中心只保留当前工作流需要的分区：

| 分区 | 用途 |
| --- | --- |
| 语音 | ASR 引擎、降级引擎和本人麦克风 |
| 节奏 | VAD、延迟、断句和转写提交 |
| 热词 | 场景术语与本地 ASR 偏置 |
| 模型 | 文本模型、视觉模型、优先级和连通性 |
| 知识库 | 本地资料检索与引用 |
| 外观 | 主题、悬浮窗、回答布局、快捷词和快捷键 |

## 开发与测试

前端：

```powershell
cd frontend
npm run build
npm test -- --run
```

后端：

```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests -q
```

## 项目结构

```text
backend/     FastAPI、ASR、LLM、知识库和历史记录
frontend/    React 实时工作台
desktop/     Electron 桌面窗口和托盘
launcher/    Windows 启动器源码
scripts/     构建与维护脚本
docs/        文档和截图
```

## 数据与隐私

转写、回答和历史记录属于本地数据。默认存储目录为 `backend/data/`，该目录中的数据库和用户材料不会进入 Git 仓库。

屏幕共享内容保护使用 Electron 的 `setContentProtection`。不同平台和共享软件的实现方式不同，实际效果应以当前环境测试为准。

## 上游项目与署名

本项目基于 [powAu3/interview-assistant](https://github.com/powAu3/interview-assistant) 开发，原项目版权归 AI Interview Assistant Contributors 所有。

上游项目使用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 许可协议。本项目保留原许可证，并对界面和交互流程进行了明显修改，包括：

- 将面试、会议和题目处理整合为统一的实时工作台。
- 增加豆包 ASR 2.0 双向流式字幕、临时结果修正和最终定稿。
- 重构逐段任务、智能回答、自定义提示词和对话历史。
- 重整悬浮窗、截图提问、设置中心、知识库和界面主题。
- 清理已不再适用的旧页面、旧设置和过期端到端测试。

上述署名不代表原项目作者认可或背书本项目的使用方式。

## 开源协议

本项目使用 [CC BY-NC 4.0](LICENSE) 许可协议。
