export const ADMIN_PAGE_SIZE = 10;

export function readAdminPage(value?: string | string[]) {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function getAdminPage(total: number, requestedPage: number, pageSize = ADMIN_PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const offset = (page - 1) * pageSize;
  return { page, pageCount, total, offset, first: total === 0 ? 0 : offset + 1, last: Math.min(offset + pageSize, total) };
}

export function paginateAdminRows<T>(rows: readonly T[], requestedPage: number, pageSize = ADMIN_PAGE_SIZE) {
  const pagination = getAdminPage(rows.length, requestedPage, pageSize);
  return { ...pagination, items: rows.slice(pagination.offset, pagination.last) };
}

export function getAdminPageNumbers(page: number, pageCount: number) {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);

  const numbers = [...new Set([1, 2, page - 1, page, page + 1, pageCount - 1, pageCount])]
    .filter((number) => number >= 1 && number <= pageCount)
    .sort((first, second) => first - second);

  return numbers.flatMap<number | "…">((number, index) => {
    const before = numbers[index - 1];
    if (number - before === 2) return [before + 1, number];
    if (number - before > 2) return ["…" as const, number];
    return [number];
  });
}

export function normalizeAdminSearch(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-EC").trim();
}

export const adminNameCollator = new Intl.Collator("es-EC", { sensitivity: "base", numeric: true });
