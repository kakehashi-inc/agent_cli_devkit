import type { SqlReader, SqlRow, SqlStatement } from '../common/sqlite/sqliteStore';

/** テーブル名から列名の集合への対応。存在しないテーブルの集合は空。 */
export type TableColumns = ReadonlyMap<string, ReadonlySet<string>>;

/** テーブルが存在し、指定の列をすべて持つか。 */
export function hasColumns(columnsOf: TableColumns, table: string, columns: readonly string[]): boolean {
    const names = columnsOf.get(table);
    return names !== undefined && names.size > 0 && columns.every(column => names.has(column));
}

/** 文字列の値はそのまま、それ以外は空文字列にする。 */
export function textOf(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** null でない文だけを 1 回で読み、文と同じ順の結果を返す。null の文の結果は空。 */
export async function queryOptional(
    reader: SqlReader,
    statements: readonly (SqlStatement | null)[]
): Promise<SqlRow[][]> {
    const results = await reader.queryAll(statements.filter(statement => statement !== null));
    let next = 0;
    return statements.map(statement => (statement ? results[next++] : []));
}
