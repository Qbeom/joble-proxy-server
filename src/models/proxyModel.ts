import { v4 as uuidv4 } from 'uuid';
import { database } from '../database/database';

export interface Proxy {
  proxy_id: string;
  ip: string;
  port: number;
  use_count: number;
  used_at: string | null;
  block_at: string | null;
}

export class ProxyModel {
  async create(ip: string, port: number): Promise<void> {
    const proxyId = uuidv4();
    const query = `
      INSERT INTO proxies (proxy_id, ip, port, use_count, used_at, block_at)
      VALUES (?, ?, ?, 0, NULL, NULL)
    `;
    await database.run(query, [proxyId, ip, port]);
  }

  async findByPort(port: number): Promise<Proxy | undefined> {
    const query = 'SELECT * FROM proxies WHERE port = ?';
    return await database.get<Proxy>(query, [port]);
  }

  async findByIp(ip: string): Promise<Proxy | undefined> {
    const query = 'SELECT * FROM proxies WHERE ip = ?';
    return await database.get<Proxy>(query, [ip]);
  }

  async getAll(): Promise<Proxy[]> {
    const query = 'SELECT * FROM proxies ORDER BY port ASC';
    return await database.all<Proxy>(query);
  }

  async getAvailableProxies(): Promise<Proxy[]> {
    const now = new Date().toISOString();
    const query = `
      SELECT * FROM proxies 
      WHERE block_at IS NULL OR block_at <= ?
      ORDER BY port ASC
    `;
    return await database.all<Proxy>(query, [now]);
  }

  async getBlockedProxies(): Promise<Proxy[]> {
    const now = new Date().toISOString();
    const query = `
      SELECT * FROM proxies 
      WHERE block_at IS NOT NULL AND block_at > ?
      ORDER BY port ASC
    `;
    return await database.all<Proxy>(query, [now]);
  }

  async updateUseCount(port: number, useCount: number, usedAt: string): Promise<void> {
    const query = `
      UPDATE proxies 
      SET use_count = ?, used_at = ?
      WHERE port = ?
    `;
    await database.run(query, [useCount, usedAt, port]);
  }

  async blockProxy(port: number, blockUntil: string): Promise<void> {
    const query = `
      UPDATE proxies 
      SET block_at = ?
      WHERE port = ?
    `;
    await database.run(query, [blockUntil, port]);
  }

  async resetUseCount(port: number): Promise<void> {
    const now = new Date().toISOString();
    const query = `
      UPDATE proxies 
      SET use_count = 1, used_at = ?
      WHERE port = ?
    `;
    await database.run(query, [now, port]);
  }

  async exists(ip: string, port: number): Promise<boolean> {
    const query = 'SELECT COUNT(*) as count FROM proxies WHERE ip = ? OR port = ?';
    const result = await database.get<{ count: number }>(query, [ip, port]);
    return result ? result.count > 0 : false;
  }
}
