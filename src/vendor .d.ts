// These two packages ship without TypeScript types. Only the parts SensoryLab uses are listed.
declare module 'jstat' {
  const pkg: {
    jStat: {
      centralF: { cdf(x: number, df1: number, df2: number): number }
      tukey: { inv(p: number, groups: number, df: number): number; cdf(q: number, groups: number, df: number): number }
      normal: { cdf(x: number, mean: number, sd: number): number; pdf(x: number, mean: number, sd: number): number }
      gammaln(x: number): number
     beta: { inv(p: number, a: number, b: number): number }
    }
  }
  export default pkg
}

declare module 'savfilewriter' {
  export type SavVariable = {
    name: string
    /** 0 = number; otherwise the text width in bytes (1–255) */
    type: number
    label?: string
    printFormat?: string
    writeFormat?: string
    values?: Record<string, string>
  }
  export const SavWriter: {
    write(
      metadata: { encoding?: string; fileLabel?: string; sysvars: SavVariable[] },
      records: Record<string, string | number | null>[],
      options?: { product?: string },
    ): ArrayBuffer
  }
}