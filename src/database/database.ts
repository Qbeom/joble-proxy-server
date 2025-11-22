import Database from 'better-sqlite3';
import { config } from '../config/config';

class DatabaseWrapper {
  private db: Database.Database | null = null;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.db = new Database(config.database.path);
        console.log('Connected to SQLite database');
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  async initialize(): Promise<void> {
    const createTableQuery = `
      CREATE TABLE IF NOT EXISTS proxies (
        proxy_id TEXT PRIMARY KEY,
        ip TEXT NOT NULL UNIQUE,
        port INTEGER NOT NULL UNIQUE,
        use_count INTEGER DEFAULT 0,
        used_at TEXT,
        block_at TEXT
      )
    `;

    try {
      this.db!.exec(createTableQuery);
      console.log('Proxies table created or already exists');
    } catch (err) {
      throw err;
    }
  }

  run(query: string, params: any[] = []): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const stmt = this.db!.prepare(query);
        stmt.run(...params);
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  get<T>(query: string, params: any[] = []): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
      try {
        const stmt = this.db!.prepare(query);
        const row = stmt.get(...params);
        resolve(row as T | undefined);
      } catch (err) {
        reject(err);
      }
    });
  }

  all<T>(query: string, params: any[] = []): Promise<T[]> {
    return new Promise((resolve, reject) => {
      try {
        const stmt = this.db!.prepare(query);
        const rows = stmt.all(...params);
        resolve(rows as T[]);
      } catch (err) {
        reject(err);
      }
    });
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        if (this.db) {
          this.db.close();
          console.log('Database connection closed');
        }
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }
}

export const database = new DatabaseWrapper();
