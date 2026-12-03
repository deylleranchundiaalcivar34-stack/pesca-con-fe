const QUERY_BATCH_SIZE = 200;
const ID_BATCH_SIZE = 40;

type QueryResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

export async function readAllRows<T>(query: (from: number, to: number) => PromiseLike<QueryResult<T>>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
    const { data, error } = await query(offset, offset + QUERY_BATCH_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < QUERY_BATCH_SIZE) return rows;
  }
}

export async function readRowsByIds<T>(ids: string[], query: (ids: string[], from: number, to: number) => PromiseLike<QueryResult<T>>) {
  const rows: T[] = [];
  for (let offset = 0; offset < ids.length; offset += ID_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + ID_BATCH_SIZE);
    rows.push(...await readAllRows((from, to) => query(batch, from, to)));
  }
  return rows;
}
