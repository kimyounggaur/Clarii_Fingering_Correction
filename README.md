# 클라리 운지 코치

클라리미니 / 클라리미니 PRO C20 앞면 7손가락 운지를 웹캠으로 비교하는 정적 웹앱입니다.

## 실행

```powershell
python -m http.server 4173
```

브라우저에서 `http://localhost:4173`을 엽니다. 카메라 권한은 `localhost`에서 허용됩니다.

## 배포

`main` 브랜치에 commit & push하면 연결된 Vercel 프로젝트 `clarii-fingering-correction`에 자동 배포됩니다.

## 구현 범위

- 클라리미니 기준층 8온음 채점
- 클라리미니 교차운지 반음 4종 고급 토글
- PRO C20 ROBKOO Sax / EWI / Saxophone 주음 키 7개 기준층 8온음 채점
- MediaPipe Tasks Vision HandLandmarker 기반 양손 21랜드마크 표시
- 2단계 캘리브레이션, 스무딩, 히스테리시스, 1.5초 정답 유지 판정
- `02 Source(SVG&PDF&HTML)` 원본 차트 SVG/PDF 미리보기 및 링크

## 한계

정면 웹캠 MVP라서 옥타브 키, 측면 반음 키, PRO C20 LP/RP/Bis/롤러는 자동 채점하지 않습니다. 이 정보는 원본 차트 미리보기로 확인합니다.
