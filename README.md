# DANIEL CAESAR // SONIC ARCHIVE & AMBIENT DAW

融合 **梦核与环境音乐 (Dreamcore / Ambient)** 与 **数字音乐工作站 (DAW)** 美学的 Daniel Caesar 音乐发展史交互式档案网站（2013–2025）。

## 核心内容
- **全时期专辑与 EP 时间轴**：涵盖 *Birds of Paradise* (2013)、*Praise Break* (2014)、*Pilgrim's Paradise* (2015)、*Freudian* (2017)、*Case Study 01* (2019)、*Never Enough* (2023) 至 *Son of Spergy* (2025)。
- **逐曲混声、乐器、人声采样与词曲谱系**：每首歌均配有分轨混音台（可调节音量推子、M 静音、S 独奏）、词曲作者、制作人、Feat. 合作歌手及采样溯源（如 Kirk Franklin、Daniel Johnston、Donnie McClurkin、Oppenheimer 访谈录音、Tommy James & the Shondells、Kanye West 等）。
- **外网散落曲目与未收录采样库 (Vault)**：收录 *Japanese Denim*、*Won't Live Here*、*Who Hurt You?*、*Waiting in Vain*，以及 SoundCloud / YouTube 早期与未发行 Demo（*Porcelain feat. Clairo*、*Sometimes*、*Horsepower*、*Somebody Else*、*Indecision*、*Sweet* 等）。
- **实时 Web Audio 环境音景引擎**：内置合成器与效果器，可点击 `PLAY AMBIENT` 聆听随时代和弦变化的环境音景，并通过 **SPACE (混响)**、**WARMTH (低通滤波)**、**GRAIN (磁带底噪)** 与 **MASTER** 旋钮实时调节，配合 Canvas 频谱与波形监测。

## 部署到 GitHub Pages
本项目为纯静态前端架构（零构建依赖，已包含 `.nojekyll` 与相对路径配置），推送到 GitHub 后即可一键部署：

1. 将本仓库推送到 GitHub（例如 `main` 分支）。
2. 打开仓库的 **Settings → Pages**。
3. 在 **Source** 中选择 **GitHub Actions**（将自动使用 `.github/workflows/deploy.yml`），或直接选择 **Deploy from a branch (`main` / `/root`)**。
4. 等待约 30 秒，即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问。
