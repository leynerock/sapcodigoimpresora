const fs = require('node:fs/promises');
const path = require('node:path');

class AuditLog {
  constructor(filePath) {
    this.filePath = filePath || path.join(process.cwd(), 'data', 'audit-log.jsonl');
  }

  async append(entry) {
    const record = {
      timestamp: new Date().toISOString(),
      ...entry,
    };

    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.appendFile(this.filePath, `${JSON.stringify(record)}\n`, 'utf8');
    return record;
  }

  async list(limit = 100) {
    try {
      const content = await fs.readFile(this.filePath, 'utf8');
      return content
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .slice(-limit)
        .reverse();
    } catch (error) {
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }
}

module.exports = { AuditLog };
