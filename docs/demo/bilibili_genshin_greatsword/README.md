# 빌리빌리 기획안 → 예연(预演) 영상: 원신 대검

빌리빌리 파트가 만든 기획안 하나를 **촬영 전에 미리 보는 영상**으로 만든 것.

| 파일 | 내용 |
|---|---|
| [preview_genshin_greatsword.mp4](preview_genshin_greatsword.mp4) | 예연 영상 (1920×1080, 약 101초, 9 MB) |
| [plan.md](plan.md) | 이 영상의 원본 기획안 `bili-20261203-004922-genshin_impact-v2` (분镜 11개, 대사·화면 문구·출처) |
| [src/](src/) | 영상을 만든 스크립트 4개 |

## 무엇을 보여 주나

- 기획안 분镜표의 11개 장면을 순서대로, 기획안의 대사(`line_zh`)와 화면 문구(`screen_text_zh`)를 그대로 써서 보여 준다.
- 화면은 전부 canvas 로 직접 그린 그림(대검 캐릭터·起手/落地/收招 세 단계·비교 카드)이다. **게임 화면이나 남의 빌리빌리 영상은 들어 있지 않다.**
- 목소리는 macOS 내장 중국어 TTS(`say -v Tingting`)로 넣은 임시 음성이다. 실제 투고본은 기획안의 「AI 声明」대로 사람이 녹음하고, 게임 화면은 본인 계정으로 녹화한다.
- 효과음(타격음)은 ffmpeg 로 합성했다. 외부 음원은 쓰지 않았다.

## 만드는 순서 (src/)

작업 폴더 `W` 에 `page.html` 을 복사해 두고, 빌리빌리 저장소 맨 위에서 실행한다.

1. `python voice.py W` — 기획안 json(`outputs/report_step3_genshin_20261203-004922.json`)의 장면별 대사를 TTS 로 읽어 `vNN.aiff` 를 만들고, 음성 길이에 맞춰 장면 시간·자막을 나눈 `timeline.json` 을 만든다.
2. `node render.mjs W video` — `page.html` 에 timeline 을 넣고 headless Chromium 으로 24fps 프레임을 찍어 ffmpeg 로 `video.mp4` 를 만든다. (`stills` 를 주면 장면별 정지 화면만)
3. `python mix.py W out.mp4` — 장면별 음성과 타격음을 시간에 맞춰 섞고 음량을 맞춰(-16 LUFS) 최종 mp4 를 만든다.

필요한 것: Python 3, Node 22 이상, ffmpeg, Playwright 의 chromium headless shell, macOS(`say`).
