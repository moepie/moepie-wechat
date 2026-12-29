# MOEPIE 开发 Skill

用同一套业务逻辑，让用户既能从微信小程序广场打开工具，也能直接请萌卿完成任务。

[开发指南](skills/capability-dev/SKILL.md) · [接口约定](skills/capability-dev/references/contract.md) · [清单格式](skills/capability-dev/references/manifest.schema.json) · [口播计时示例](skills/capability-dev/assets/speech-timer)

## 安装到当前项目

在项目目录运行以下命令。使用前可先查看上方的开发指南和脚本。

```sh
npx skills@1.12.2 add moepie/moepie-wechat --skill moepie-capability-dev --agent codex --copy
```

在项目中打开 Codex，试着提出这样的需求。

> 使用 $moepie-capability-dev 做一个口播时长估算工具。给出独立工具页和对话输入，验证 600 字稿件按每分钟 180 字朗读能否在 3 分钟内讲完。先在本地运行测试，不提交。

## 验证口播计时

建议使用 Node.js 24 和 Python 3，在安装后的项目根目录运行。

```sh
skill=.agents/skills/moepie-capability-dev
node --test "$skill"/assets/speech-timer/test/*.test.mjs
python3 -I -B "$skill/scripts/package.py" "$skill/assets/speech-timer" demo.moepie.json
```

示例含 8 项测试。600 字按每分钟 180 字估算，预计用时 3 分 20 秒。若限时 3 分钟，建议精简 60 字，或把语速提高到每分钟 200 字。示例只需要字数、语速和限时，无需提供原稿或录音。

打包命令只写本地新文件。再次运行时请更换输出文件名。样例源码摘要为 `d9b5dddde92974f6e519a58de768f85fba2d9c1f8f54ca210f57bf02a6cbd842`。

## 交付范围

请先阅读[实际接入范围](skills/capability-dev/references/compatibility.md)。准备 Python 3 和 Node.js 22+，在 Skill 目录先运行 `python3 -I -B scripts/deliver.py check 源码目录`。检查无需登录。本人数据用 read 联调，敏感信息不进入对话。

开发 Skill v0.9 支持免输码完整源码投稿，支持本地开发、测试与打包。请勿在公开 Issue、Pull Request 或聊天中提交私有源码、个人信息或登录码。由 Agent 在 Skill 目录执行以下命令。网页只用于微信登录、配对和[查看进度与意见](https://www.moegreeter.com/progress)。

```sh
python3 -I -B scripts/deliver.py submit 源码目录
python3 -I -B scripts/deliver.py status
python3 -I -B scripts/deliver.py submit 修订后源码目录 --previous 上一版收件编号
```

电脑核对文件清单，点击「同意并显示扫码页」，用 moepie 广场扫一扫并在手机确认配对。Skill 自动提交并返回收件编号。无需输入验证码。无桌面时在命令末尾加 `--no-browser`，仅本人打开核对页。保存回执编号，超时请先查进度。待审版本不可覆盖，按退修意见更新版本号再交。旧稿也按 v0.9 规则检查，收件端会核对同样的要求。

先按[体验设计与验收记录](skills/capability-dev/references/experience.md)走一遍完整任务。每个版本分别说明用户如何独立完成、萌卿结合当前内容帮了什么。用两组不同的选择核对切换、取消和返回。涉及角色、朗读、跨工具交付、计费或内容选编时按需补验。

一项投稿只解决一个日常任务，首次使用无需教学。例如萌学·数学可以单独投稿，语文、数学和英语请分别提交。每项工具需交付完整源码、独立工具页、使用说明、测试与授权依据。开发团队审核质量和可靠性，运营团队独立判断上架价值。经授权后由 MOEPIE 统一集成和维护。
