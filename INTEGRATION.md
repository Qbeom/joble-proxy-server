# joble-proxy-iwinv 컨트롤 서버에 편입하기

이 서버를 그대로 두고, 옆에 **노드 에이전트 하나만 더 띄우면** 여기서 관리하는
IP 들이 컨트롤 서버의 순환 풀에 그대로 들어간다. 이 프로젝트의 구조는 바꾸지 않는다.

```
클라이언트 ─▶ 컨트롤 서버(58080/5808x) ─WS터널─▶ 노드 에이전트(upstream 모드)
                                                    │ CONNECT 127.0.0.1:9400+
                                                    ▼
                                            joble-proxy-server ─▶ 외부
```

## 1. 이 서버 설정

`.env` (없으면 `.env.example` 복사):

```env
PROXY_BIND_HOST=0.0.0.0
ALLOWED_IPS=221.139.129.141,58.229.240.201,127.0.0.1
ALLOW_LOOPBACK=true
```

```bash
npm install && npm run build && npm run init-db && npm start
```

## 2. 같은 서버에 노드 에이전트 설치

```bash
git clone <joble-proxy-iwinv> /opt/joble-proxy
sudo /opt/joble-proxy/scripts/install.sh node
```

`/opt/joble-proxy/.env`:

```env
NODE_ID=legacy-proxy-01
CONTROL_URL=ws://221.139.129.141:58080/agent
NODE_TOKEN=<컨트롤 서버와 동일한 값>

NODE_MODE=upstream
UPSTREAM_HOST=127.0.0.1
UPSTREAM_API_URL=http://127.0.0.1:9080/api/proxy
```

```bash
sudo systemctl start joble-proxy-node
```

에이전트가 `GET /api/proxy` 로 `ip ↔ port` 목록을 읽어 컨트롤 서버에 등록하고,
요청이 오면 해당 포트로 `CONNECT` 해서 내보낸다. IP 를 추가/삭제하면
`UPSTREAM_REFRESH_MS`(기본 30초) 주기로 자동 반영된다.

## 3. 기존 API 클라이언트

컨트롤 서버가 같은 시그니처를 그대로 제공하므로 **baseURL 만 바꾸면 된다.**

| 엔드포인트 | 동작 |
|---|---|
| `GET /api/proxy/:index` | `{ success, port }` — 전체 노드를 아우르는 풀에서 배정 |
| `GET /api/proxy` | `{ enable: {...}, disable: {...} }` |
| `POST /api/proxy/block` | `{ port, hour }` |

```diff
- const api = axios.create({ baseURL: 'http://101.250.50.30:9080' });
+ const api = axios.create({ baseURL: 'http://127.0.0.1:58080' });
```

반환되는 `port` 는 컨트롤 서버의 로컬 포트(58081+)라서, 프록시 대상도
`101.250.50.30:9400` 이 아니라 `127.0.0.1:<port>` 가 된다.

## 이번에 함께 고친 것

- **평문 HTTP 프록시 경로**: `http-proxy` 에 절대 URI 를 `target` 으로 넘기고 있어
  업스트림 경로가 `/path` + `http://host/path` 로 이어붙던 문제가 있었다.
  `http.request` 로 직접 포워딩하도록 바꾸고 hop-by-hop 헤더를 제거한다.
  (`http-proxy` 의존성 제거)
- **CONNECT 포트 누락**: `CONNECT host` 처럼 포트가 없으면 `parseInt('')` 가 `NaN` 이
  되던 문제 → 기본값 443.
- **화이트리스트**: CIDR 과 루프백을 지원한다. 같은 호스트의 노드 에이전트가
  붙으려면 루프백 허용이 필요하다.
- **`PROXY_BIND_HOST`**: 프록시 리스너 bind 주소를 분리했다. 기본값은 기존과 동일한 `MAIN_IP`.
