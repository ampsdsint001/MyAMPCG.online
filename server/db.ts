import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';

export interface MysqlConfig {
  host: string;
  port: number;
  user: string;
  password?: string;
  database: string;
  ssl?: boolean;
  enabled?: boolean;
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'mysql_config.json');

// Default / fallback configuration
function getInitialConfig(): MysqlConfig {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return {
        host: data.host || process.env.MYSQL_HOST || 'localhost',
        port: Number(data.port || process.env.MYSQL_PORT || 3306),
        user: data.user || process.env.MYSQL_USER || 'helpdesk_user',
        password: data.password !== undefined ? data.password : (process.env.MYSQL_PASSWORD || ''),
        database: data.database || process.env.MYSQL_DATABASE || 'amp_helpdesk',
        ssl: Boolean(data.ssl ?? (process.env.MYSQL_SSL === 'true')),
        enabled: Boolean(data.enabled ?? (Boolean(process.env.MYSQL_HOST) || Boolean(process.env.DATABASE_URL))),
      };
    } catch (e) {
      console.warn('[MySQL Config Read Notice]:', e);
    }
  }

  return {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'helpdesk_user',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'amp_helpdesk',
    ssl: process.env.MYSQL_SSL === 'true',
    enabled: Boolean(process.env.MYSQL_HOST || process.env.DATABASE_URL),
  };
}

let currentConfig: MysqlConfig = getInitialConfig();
let pool: mysql.Pool | null = null;
let isConnected = false;
let lastError: string | null = null;
let lastConnectedAt: string | null = null;

export function saveMysqlConfig(newConfig: Partial<MysqlConfig>): MysqlConfig {
  currentConfig = {
    ...currentConfig,
    ...newConfig,
    port: Number(newConfig.port || currentConfig.port || 3306),
  };

  try {
    const dir = path.dirname(CONFIG_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(currentConfig, null, 2), 'utf8');
  } catch (err) {
    console.error('[MySQL Config Write Error]:', err);
  }

  return currentConfig;
}

export function getStoredMysqlConfig(): MysqlConfig {
  return { ...currentConfig };
}

export async function testMysqlConnection(cfg: MysqlConfig): Promise<{ success: boolean; message: string; pingMs?: number }> {
  const start = Date.now();
  let tempConn: mysql.Connection | null = null;
  try {
    tempConn = await mysql.createConnection({
      host: cfg.host,
      port: Number(cfg.port) || 3306,
      user: cfg.user,
      password: cfg.password || undefined,
      database: cfg.database,
      connectTimeout: 4000,
      ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
    });

    await tempConn.ping();
    const pingMs = Date.now() - start;
    await tempConn.end();

    return {
      success: true,
      message: `Connection successful to MySQL database '${cfg.database}' at ${cfg.host}:${cfg.port}`,
      pingMs,
    };
  } catch (err: any) {
    if (tempConn) {
      try { await tempConn.end(); } catch (_) {}
    }
    const message = err.message || String(err);
    return {
      success: false,
      message: `Failed to connect to MySQL (${cfg.host}:${cfg.port}): ${message}`,
    };
  }
}

export async function initMysqlPool(): Promise<boolean> {
  if (pool) {
    try {
      await pool.end();
    } catch (_) {}
    pool = null;
  }

  if (!currentConfig.enabled && !process.env.MYSQL_HOST && !process.env.DATABASE_URL) {
    isConnected = false;
    lastError = 'MySQL disabled or not yet configured. Operating on reliable local JSON file persistence.';
    return false;
  }

  try {
    pool = mysql.createPool({
      host: currentConfig.host,
      port: currentConfig.port,
      user: currentConfig.user,
      password: currentConfig.password || undefined,
      database: currentConfig.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 5000,
      ssl: currentConfig.ssl ? { rejectUnauthorized: false } : undefined,
    });

    // Test ping and run migrations
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();

    isConnected = true;
    lastError = null;
    lastConnectedAt = new Date().toISOString();
    console.log(`[MySQL Database] Successfully connected to '${currentConfig.database}' on ${currentConfig.host}:${currentConfig.port}`);

    // Create required tables
    await createDatabaseTables();
    return true;
  } catch (err: any) {
    isConnected = false;
    lastError = err.message || String(err);
    console.warn(`[MySQL Database Notice]: Could not connect to MySQL (${currentConfig.host}:${currentConfig.port}). Falling back to local data store:`, lastError);
    return false;
  }
}

export async function createDatabaseTables(): Promise<void> {
  if (!pool || !isConnected) return;

  const queries = [
    `CREATE TABLE IF NOT EXISTS tickets (
      id VARCHAR(64) PRIMARY KEY,
      type VARCHAR(32) NOT NULL DEFAULT 'offline_ticket',
      source VARCHAR(32) DEFAULT 'web',
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      organization VARCHAR(255) DEFAULT '',
      subject VARCHAR(500) NOT NULL,
      message LONGTEXT,
      messages JSON,
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      priority VARCHAR(32) DEFAULT 'medium',
      department VARCHAR(255) DEFAULT 'General Support',
      cf_number VARCHAR(64) DEFAULT NULL,
      effective_date VARCHAR(64) DEFAULT NULL,
      assigned_agent VARCHAR(255) DEFAULT NULL,
      agent_accepted BOOLEAN DEFAULT FALSE,
      agent_rejected BOOLEAN DEFAULT FALSE,
      rejection_reason TEXT DEFAULT NULL,
      body_html LONGTEXT DEFAULT NULL,
      auto_converted_at VARCHAR(64) DEFAULT NULL,
      auto_converted_reason TEXT DEFAULT NULL,
      chat_invite_url TEXT DEFAULT NULL,
      chat_invite_sent_at VARCHAR(64) DEFAULT NULL,
      created_at VARCHAR(64) NOT NULL,
      resolved_at VARCHAR(64) DEFAULT NULL,
      resolution_notes TEXT DEFAULT NULL,
      notes JSON DEFAULT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    `CREATE TABLE IF NOT EXISTS email_logs (
      id VARCHAR(64) PRIMARY KEY,
      ticket_id VARCHAR(64) DEFAULT NULL,
      ticket_subject VARCHAR(500) DEFAULT NULL,
      recipient VARCHAR(255) NOT NULL,
      sender_email VARCHAR(255) NOT NULL,
      subject VARCHAR(500) DEFAULT '',
      body LONGTEXT,
      body_html LONGTEXT,
      sent_at VARCHAR(64) NOT NULL,
      status VARCHAR(64) NOT NULL DEFAULT 'incoming',
      direction VARCHAR(32) NOT NULL DEFAULT 'incoming',
      source VARCHAR(128) DEFAULT 'mail.spacemail.com',
      filter_note TEXT DEFAULT NULL,
      is_indirect_or_forwarded BOOLEAN DEFAULT FALSE,
      is_bounce_alert BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    `CREATE TABLE IF NOT EXISTS cabinet_documents (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(500) NOT NULL,
      url LONGTEXT NOT NULL,
      type VARCHAR(128) NOT NULL DEFAULT 'application/pdf',
      size_bytes BIGINT DEFAULT 0,
      uploaded_at VARCHAR(64) NOT NULL,
      uploaded_by VARCHAR(255) NOT NULL,
      ticket_id VARCHAR(64) DEFAULT NULL,
      ticket_subject VARCHAR(500) DEFAULT NULL,
      category VARCHAR(64) NOT NULL DEFAULT 'attachment',
      notes TEXT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    `CREATE TABLE IF NOT EXISTS departments (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      code VARCHAR(64) NOT NULL,
      description TEXT,
      lead_name VARCHAR(255) DEFAULT '',
      lead_email VARCHAR(255) DEFAULT '',
      assigned_agents JSON DEFAULT NULL,
      auto_assign_rule VARCHAR(64) DEFAULT 'lead_default',
      enable_forwarding BOOLEAN DEFAULT FALSE,
      forward_email VARCHAR(255) DEFAULT '',
      forward_trigger VARCHAR(64) DEFAULT 'all_new',
      forward_mode VARCHAR(64) DEFAULT 'copy',
      auto_reply_message TEXT DEFAULT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    `CREATE TABLE IF NOT EXISTS agents (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      role VARCHAR(64) NOT NULL DEFAULT 'agent',
      pin VARCHAR(64) NOT NULL,
      password VARCHAR(255) DEFAULT NULL,
      department VARCHAR(255) DEFAULT 'General Support',
      status VARCHAR(64) NOT NULL DEFAULT 'active',
      phone VARCHAR(64) DEFAULT NULL,
      created_at VARCHAR(64) NOT NULL,
      last_login VARCHAR(64) DEFAULT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
  ];

  for (const q of queries) {
    try {
      await pool.query(q);
    } catch (err) {
      console.error('[MySQL Table Init Error]:', err);
    }
  }

  console.log('[MySQL Database] Schema tables verified and ready.');
}

export async function getMysqlDbStatus(): Promise<{
  enabled: boolean;
  connected: boolean;
  host: string;
  port: number;
  user: string;
  database: string;
  ssl: boolean;
  lastConnectedAt: string | null;
  lastError: string | null;
  tableCounts: {
    tickets: number;
    emailLogs: number;
    cabinetDocs: number;
    agents: number;
  };
}> {
  const counts = { tickets: 0, emailLogs: 0, cabinetDocs: 0, agents: 0 };

  if (pool && isConnected) {
    try {
      const [tktCount]: any = await pool.query('SELECT COUNT(*) as cnt FROM tickets');
      counts.tickets = tktCount[0]?.cnt || 0;

      const [logCount]: any = await pool.query('SELECT COUNT(*) as cnt FROM email_logs');
      counts.emailLogs = logCount[0]?.cnt || 0;

      const [cabCount]: any = await pool.query('SELECT COUNT(*) as cnt FROM cabinet_documents');
      counts.cabinetDocs = cabCount[0]?.cnt || 0;

      const [agtCount]: any = await pool.query('SELECT COUNT(*) as cnt FROM agents');
      counts.agents = agtCount[0]?.cnt || 0;
    } catch (e: any) {
      console.warn('[MySQL Count Fetch Notice]:', e.message);
    }
  }

  return {
    enabled: currentConfig.enabled ?? false,
    connected: isConnected,
    host: currentConfig.host,
    port: currentConfig.port,
    user: currentConfig.user,
    database: currentConfig.database,
    ssl: currentConfig.ssl ?? false,
    lastConnectedAt,
    lastError,
    tableCounts: counts,
  };
}

// Helpers for syncing data into MySQL when active
export async function syncTicketToMysql(ticket: any): Promise<void> {
  if (!pool || !isConnected) return;
  try {
    const query = `
      INSERT INTO tickets (
        id, type, source, name, email, organization, subject, message, messages,
        status, priority, department, cf_number, effective_date, assigned_agent,
        agent_accepted, agent_rejected, rejection_reason, body_html, auto_converted_at,
        auto_converted_reason, chat_invite_url, chat_invite_sent_at, created_at,
        resolved_at, resolution_notes, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        type = VALUES(type),
        name = VALUES(name),
        email = VALUES(email),
        organization = VALUES(organization),
        subject = VALUES(subject),
        message = VALUES(message),
        messages = VALUES(messages),
        status = VALUES(status),
        priority = VALUES(priority),
        department = VALUES(department),
        cf_number = VALUES(cf_number),
        effective_date = VALUES(effective_date),
        assigned_agent = VALUES(assigned_agent),
        agent_accepted = VALUES(agent_accepted),
        agent_rejected = VALUES(agent_rejected),
        rejection_reason = VALUES(rejection_reason),
        body_html = VALUES(body_html),
        auto_converted_at = VALUES(auto_converted_at),
        auto_converted_reason = VALUES(auto_converted_reason),
        chat_invite_url = VALUES(chat_invite_url),
        chat_invite_sent_at = VALUES(chat_invite_sent_at),
        resolved_at = VALUES(resolved_at),
        resolution_notes = VALUES(resolution_notes),
        notes = VALUES(notes);
    `;

    await pool.query(query, [
      ticket.id,
      ticket.type || 'offline_ticket',
      ticket.source || 'web',
      ticket.name || 'Anonymous',
      ticket.email || '',
      ticket.organization || '',
      ticket.subject || 'Support Ticket',
      ticket.message || '',
      JSON.stringify(ticket.messages || []),
      ticket.status || 'open',
      ticket.priority || 'medium',
      ticket.department || 'General Support',
      ticket.cfNumber || null,
      ticket.effectiveDate || null,
      ticket.assignedAgent || null,
      Boolean(ticket.agentAccepted),
      Boolean(ticket.agentRejected),
      ticket.rejectionReason || null,
      ticket.bodyHtml || null,
      ticket.autoConvertedAt || null,
      ticket.autoConvertedReason || null,
      ticket.chatInviteUrl || null,
      ticket.chatInviteSentAt || null,
      ticket.createdAt || new Date().toISOString(),
      ticket.resolvedAt || null,
      ticket.resolutionNotes || null,
      JSON.stringify(ticket.notes || []),
    ]);
  } catch (err) {
    console.warn(`[MySQL syncTicket Error (${ticket.id})]:`, err);
  }
}

export async function syncCabinetDocToMysql(doc: any): Promise<void> {
  if (!pool || !isConnected) return;
  try {
    const query = `
      INSERT INTO cabinet_documents (
        id, name, url, type, size_bytes, uploaded_at, uploaded_by, ticket_id, ticket_subject, category, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        url = VALUES(url),
        type = VALUES(type),
        size_bytes = VALUES(size_bytes),
        ticket_id = VALUES(ticket_id),
        ticket_subject = VALUES(ticket_subject),
        category = VALUES(category),
        notes = VALUES(notes);
    `;

    await pool.query(query, [
      doc.id,
      doc.name,
      doc.url,
      doc.type || 'application/pdf',
      Number(doc.sizeBytes) || 0,
      doc.uploadedAt || new Date().toISOString(),
      doc.uploadedBy || 'System',
      doc.ticketId || null,
      doc.ticketSubject || null,
      doc.category || 'attachment',
      doc.notes || null,
    ]);
  } catch (err) {
    console.warn(`[MySQL syncCabinetDoc Error (${doc.id})]:`, err);
  }
}

export async function syncEmailLogToMysql(log: any): Promise<void> {
  if (!pool || !isConnected) return;
  try {
    const query = `
      INSERT INTO email_logs (
        id, ticket_id, ticket_subject, recipient, sender_email, subject, body, body_html,
        sent_at, status, direction, source, filter_note, is_indirect_or_forwarded, is_bounce_alert
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        ticket_id = VALUES(ticket_id),
        status = VALUES(status),
        filter_note = VALUES(filter_note);
    `;

    await pool.query(query, [
      log.id,
      log.ticketId || null,
      log.ticketSubject || null,
      log.recipient || '',
      log.senderEmail || '',
      log.subject || '',
      log.body || '',
      log.bodyHtml || null,
      log.sentAt || new Date().toISOString(),
      log.status || 'incoming',
      log.direction || 'incoming',
      log.source || 'mail.spacemail.com',
      log.filterNote || null,
      Boolean(log.isIndirectOrForwarded),
      Boolean(log.isBounceAlert),
    ]);
  } catch (err) {
    console.warn(`[MySQL syncEmailLog Error (${log.id})]:`, err);
  }
}

export async function syncAgentToMysql(agent: any): Promise<void> {
  if (!pool || !isConnected) return;
  try {
    const query = `
      INSERT INTO agents (
        id, name, email, role, pin, password, department, status, phone, created_at, last_login
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        role = VALUES(role),
        pin = VALUES(pin),
        password = VALUES(password),
        department = VALUES(department),
        status = VALUES(status),
        phone = VALUES(phone),
        last_login = VALUES(last_login);
    `;

    await pool.query(query, [
      agent.id,
      agent.name,
      agent.email,
      agent.role || 'agent',
      agent.pin || '1234',
      agent.password || null,
      agent.department || 'General Support',
      agent.status || 'active',
      agent.phone || null,
      agent.createdAt || new Date().toISOString(),
      agent.lastLogin || null,
    ]);
  } catch (err) {
    console.warn(`[MySQL syncAgent Error (${agent.id})]:`, err);
  }
}

// Bulk migration helper: migrate all local JSON data into MySQL
export async function migrateAllJsonToMysql(data: {
  tickets: any[];
  logs: any[];
  cabinet: any[];
  agents: any[];
}): Promise<{ success: boolean; migrated: { tickets: number; logs: number; cabinet: number; agents: number } }> {
  if (!pool || !isConnected) {
    throw new Error('MySQL is not connected. Please verify connection credentials before migrating data.');
  }

  let ticketsCount = 0;
  let logsCount = 0;
  let cabCount = 0;
  let agtCount = 0;

  for (const t of data.tickets || []) {
    await syncTicketToMysql(t);
    ticketsCount++;
  }

  for (const l of data.logs || []) {
    await syncEmailLogToMysql(l);
    logsCount++;
  }

  for (const c of data.cabinet || []) {
    await syncCabinetDocToMysql(c);
    cabCount++;
  }

  for (const a of data.agents || []) {
    await syncAgentToMysql(a);
    agtCount++;
  }

  return {
    success: true,
    migrated: {
      tickets: ticketsCount,
      logs: logsCount,
      cabinet: cabCount,
      agents: agtCount,
    },
  };
}
