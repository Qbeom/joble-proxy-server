import dotenv from 'dotenv';

dotenv.config();

export const config = {
  server: {
    mainIp: process.env.MAIN_IP || '101.250.50.30',
    apiPort: parseInt(process.env.API_PORT || '9080'),
    proxyStartPort: parseInt(process.env.PROXY_START_PORT || '9400'),
    // 프록시 리스너 bind 주소. 기본값은 기존 동작(mainIp)과 동일하다.
    // joble-proxy-iwinv 노드 에이전트를 같은 서버에 띄워 붙일 때는
    // 0.0.0.0 으로 두고 UPSTREAM_HOST=127.0.0.1 을 쓰면 편하다.
    proxyBindHost: process.env.PROXY_BIND_HOST || process.env.MAIN_IP || '101.250.50.30',
  },

  proxy: {
    ipList: (process.env.PROXY_IP || '').split(',').map(ip => ip.trim()).filter(ip => ip),
    maxUseCount: parseInt(process.env.MAX_USE_COUNT || '10'),
    useCountResetHours: parseInt(process.env.USE_COUNT_RESET_HOURS || '1'),
  },
  
  security: {
    // 정확 일치뿐 아니라 CIDR(예: 221.139.129.0/24) 도 사용할 수 있다.
    allowedIps: (process.env.ALLOWED_IPS || '127.0.0.1').split(',').map(ip => ip.trim()).filter(ip => ip),
    // 같은 서버에서 도는 노드 에이전트가 붙을 수 있도록 기본 허용.
    allowLoopback: (process.env.ALLOW_LOOPBACK || 'true').toLowerCase() !== 'false',
  },
  
  database: {
    path: process.env.DB_PATH || './proxy.db',
  },
  
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
};

// IP 리스트 가져오기
export function getProxyIpList(): string[] {
  return config.proxy.ipList;
}
