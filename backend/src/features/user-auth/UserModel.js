import { query } from "../../../config/db.js";

export const UserModel = {
  async create({ userName, email, passwordHash }) {
    const sql = `
      INSERT INTO users (username, email, password_hash)
      VALUES ($1, LOWER(TRIM($2)), $3)
      RETURNING id, username, role, email, created_at, updated_at
    `;
    const result = await query(sql, [userName, email, passwordHash]);
    return result.rows[0];
  },
  async findByEmail(email){
    const sql = `SELECT id, username,role,email,password_hash,created_at,updated_at FROM users WHERE email = LOWER(TRIM($1)) LIMIT 1`;
    const result = await query(sql, [email]);
    return result.rows[0] ?? null;
  },
  async findById(id){
    const sql = `SELECT id, username,role,email,created_at,updated_at FROM users WHERE id = $1`;
    const result = await query(sql,[id]);
    return result.rows[0] ?? null;
  }
};