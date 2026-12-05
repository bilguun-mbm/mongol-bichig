/**
 * Ойролцоо үсгийн жигнэсэн Левенштейн зай (шүд/шилбэ, ж/з, ч/ц гэх мэт андууралд хөнгөн оноо өгнө)
 */
export function weightedEditDistance(a, b, confusableMap, confusableCost = 0.35, maxLenDiff = 2) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxLenDiff) return 99;

  const dp = Array.from({ length: m + 1 }, () => new Float32Array(n + 1));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1];
      const cb = b[j - 1];
      let subCost = 0;
      if (ca !== cb) {
        const alts = confusableMap.get(ca);
        subCost = alts && alts.includes(cb) ? confusableCost : 1.0;
      }
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + subCost);
    }
  }
  return dp[m][n];
}
