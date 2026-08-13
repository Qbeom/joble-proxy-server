import http from 'http';
import net from 'net';
import { config } from '../config/config';
import { isIpAllowed, normalizeIp } from '../utils/ipAccess';

/**
 * IP 하나당 포트 하나를 여는 HTTP/HTTPS 프록시.
 *
 * - CONNECT       : raw 터널 (HTTPS)
 * - 절대 URI 요청 : 평문 HTTP 프록시
 *
 * 어느 쪽이든 outbound 소켓을 해당 IP 로 bind 해서 나간다.
 */

/** 한 홉에만 의미가 있는 헤더. 그대로 전달하면 안 된다. */
const HOP_BY_HOP = new Set([
  'connection',
  'proxy-connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/**
 * 'example.com:443', 'example.com', '[::1]:443' 를 파싱한다.
 *
 * new URL() 은 스킴의 기본 포트를 지워버리기 때문에 CONNECT 대상 파싱에는 쓸 수 없다.
 * ('http://example.com:80' -> .port === '')
 */
function parseAuthority(authority: string, defaultPort: number): { hostname: string; port: number } | null {
  const value = authority.trim();
  if (!value) return null;

  let hostname: string;
  let portText: string;

  if (value.startsWith('[')) {           // IPv6 리터럴
    const end = value.indexOf(']');
    if (end === -1) return null;
    hostname = value.slice(1, end);
    const rest = value.slice(end + 1);
    portText = rest.startsWith(':') ? rest.slice(1) : '';
  } else {
    const idx = value.lastIndexOf(':');
    hostname = idx === -1 ? value : value.slice(0, idx);
    portText = idx === -1 ? '' : value.slice(idx + 1);
  }

  const port = portText === '' ? defaultPort : Number(portText);
  if (!hostname || !Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { hostname, port };
}

function filterHeaders(headers: http.IncomingHttpHeaders): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    if (HOP_BY_HOP.has(key.toLowerCase())) continue;
    out[key] = value;
  }
  return out;
}

export class HttpProxyServer {
  private servers: Map<number, http.Server> = new Map();
  private proxyMap: Map<number, string> = new Map();

  constructor() {
    this.initializeProxyMapping();
  }

  private initializeProxyMapping(): void {
    const proxyIps = config.proxy.ipList;

    proxyIps.forEach((ip, index) => {
      const port = config.server.proxyStartPort + index;
      this.proxyMap.set(port, ip);
    });

    console.log(`Initialized ${this.proxyMap.size} proxy mappings`);
  }

  private isAllowed(socket: net.Socket): boolean {
    const clientIp = normalizeIp(socket.remoteAddress);
    return isIpAllowed(clientIp, config.security.allowedIps, config.security.allowLoopback);
  }

  private createProxyServer(port: number, outboundIp: string): http.Server {
    const server = http.createServer((req, res) => {
      if (!this.isAllowed(req.socket)) {
        console.log(`Proxy port ${port}: Blocked request from ${normalizeIp(req.socket.remoteAddress)}`);
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }

      let targetUrl: URL;
      try {
        // 프록시 요청은 절대 URI 로 온다. Host 헤더가 있는 origin-form 도 받아준다.
        targetUrl = (req.url || '').startsWith('/')
          ? new URL(req.url || '/', `http://${req.headers.host}`)
          : new URL(req.url || '');
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Bad Request: Invalid URL');
        return;
      }

      if (targetUrl.protocol !== 'http:') {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end(`Bad Request: unsupported scheme ${targetUrl.protocol} (use CONNECT for https)`);
        return;
      }

      const upstream = http.request({
        method: req.method,
        host: targetUrl.hostname,
        port: Number(targetUrl.port || 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        headers: filterHeaders(req.headers),
        setHost: false,
        localAddress: outboundIp,
      });

      upstream.on('response', (upRes) => {
        res.writeHead(upRes.statusCode || 502, filterHeaders(upRes.headers));
        upRes.pipe(res);
        upRes.on('error', () => res.destroy());
      });

      upstream.on('error', (error: Error) => {
        console.error(`Proxy error on port ${port}:`, error.message);
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'text/plain' });
          res.end('Bad Gateway');
        } else {
          res.destroy();
        }
      });

      res.on('close', () => {
        if (!upstream.destroyed) upstream.destroy();
      });

      req.pipe(upstream);
      req.on('error', () => upstream.destroy());
    });

    // HTTPS 터널링 지원 (CONNECT 메서드)
    server.on('connect', (req, clientSocket, head) => {
      const socket = clientSocket as net.Socket;

      if (!this.isAllowed(socket)) {
        console.log(`Proxy port ${port}: Blocked CONNECT from ${normalizeIp(socket.remoteAddress)}`);
        socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
        return;
      }

      // CONNECT 대상은 'host:port' 형태다. new URL() 로 파싱하면 안 된다 —
      // 'http://host:80' 처럼 스킴의 기본 포트와 같으면 .port 가 빈 문자열로
      // 정규화돼서, CONNECT host:80 이 443 으로 나가버린다.
      const target = parseAuthority(req.url ?? '', 443);
      if (!target) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
        return;
      }
      const { hostname, port: targetPort } = target;

      console.log(`CONNECT request to ${hostname}:${targetPort} via ${outboundIp}`);

      // 타겟 서버에 연결 (outbound IP 바인딩)
      const serverSocket = net.connect(
        {
          host: hostname,
          port: targetPort,
          localAddress: outboundIp,
        },
        () => {
          socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
          if (head && head.length) serverSocket.write(head);
          serverSocket.pipe(socket);
          socket.pipe(serverSocket);
        },
      );

      serverSocket.on('error', (err: Error) => {
        console.error(`CONNECT error on port ${port}:`, err.message);
        if (!socket.destroyed) socket.destroy();
      });

      socket.on('error', (err: Error) => {
        console.error(`Client socket error on port ${port}:`, err.message);
        if (!serverSocket.destroyed) serverSocket.destroy();
      });
    });

    server.on('clientError', (_err, socket) => {
      if (!(socket as net.Socket).destroyed) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    });

    return server;
  }

  async start(): Promise<void> {
    const promises: Promise<void>[] = [];

    this.proxyMap.forEach((outboundIp, port) => {
      const server = this.createProxyServer(port, outboundIp);
      this.servers.set(port, server);

      const promise = new Promise<void>((resolve, reject) => {
        server.listen(port, config.server.proxyBindHost, () => {
          console.log(`HTTP/HTTPS Proxy Server on port ${port} -> outbound IP: ${outboundIp}`);
          resolve();
        });

        server.on('error', (err: Error) => {
          console.error(`Failed to start proxy server on port ${port}:`, err);
          reject(err);
        });
      });

      promises.push(promise);
    });

    await Promise.all(promises);
    console.log(`All ${this.servers.size} proxy servers started with HTTPS support`);
  }

  stop(): void {
    this.servers.forEach((server, port) => {
      server.close(() => {
        console.log(`Proxy server on port ${port} stopped`);
      });
    });
    this.servers.clear();
  }
}
