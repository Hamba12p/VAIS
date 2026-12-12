export const sqlLiteral = value => `'${String(value).replaceAll("'", "''")}'`;
