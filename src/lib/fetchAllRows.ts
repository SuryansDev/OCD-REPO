const PAGE_SIZE = 1000;

/**
 * Supabase returns at most 1,000 rows per request and does not say when it cut
 * the rest off. This keeps asking until everything has arrived.
 * The query needs a stable order, or rows can repeat or go missing between pages.
 */
export async function fetchAllRows<T = any>(
  getPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getPage(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}
