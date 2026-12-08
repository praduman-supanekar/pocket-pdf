import process from 'node:process';
import {
  addWatermark,
  createSamplePdf,
  inspectAndScrubMetadata,
  mergePdfs,
  optimizePdf,
} from './core/pdfEngine';
import { formatBytes } from './core/privacyProof';

interface BenchRow {
  operation: string;
  durationMs: number;
  rssMb: number;
  heapMb: number;
  outputSize: string;
}

function toMb(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

async function measure<T>(
  operation: string,
  fn: () => Promise<{ result: T; outBytes: number }>
): Promise<{ result: T; row: BenchRow }> {
  const start = performance.now();
  const { result, outBytes } = await fn();
  const durationMs = Number((performance.now() - start).toFixed(2));
  const mem = process.memoryUsage();
  return {
    result,
    row: {
      operation,
      durationMs,
      rssMb: toMb(mem.rss),
      heapMb: toMb(mem.heapUsed),
      outputSize: formatBytes(outBytes),
    },
  };
}

async function runBenchmark() {
  console.log('PocketPDF Local Performance Benchmark (100% Pure JS / pdf-lib)');
  console.log(`Runtime: Node ${process.version} (${process.platform}/${process.arch})\n`);

  const rows: BenchRow[] = [];

  const { result: docA, row: genARow } = await measure('Generate 12-page PDF A', async () => {
    const bytes = await createSamplePdf('brief', 12);
    return { result: bytes, outBytes: bytes.byteLength };
  });
  rows.push(genARow);

  const { result: docB, row: genBRow } = await measure('Generate 12-page PDF B', async () => {
    const bytes = await createSamplePdf('appendix', 12);
    return { result: bytes, outBytes: bytes.byteLength };
  });
  rows.push(genBRow);

  const { result: merged, row: mergeRow } = await measure('Merge (24 pages total)', async () => {
    const bytes = await mergePdfs([docA, docB]);
    return { result: bytes, outBytes: bytes.byteLength };
  });
  rows.push(mergeRow);

  const { result: watermarked, row: wmRow } = await measure('Watermark (24 pages)', async () => {
    const bytes = await addWatermark(merged, {
      text: 'CONFIDENTIAL BENCHMARK',
      opacity: 0.2,
      fontSize: 44,
      angle: 45,
    });
    return { result: bytes, outBytes: bytes.byteLength };
  });
  rows.push(wmRow);

  const { result: scrubbed, row: scrubRow } = await measure('Scrub Metadata (24 pages)', async () => {
    const res = await inspectAndScrubMetadata(watermarked);
    return { result: res.bytes, outBytes: res.bytes.byteLength };
  });
  rows.push(scrubRow);

  const { result: optimized, row: optRow } = await measure('Optimize Object Streams', async () => {
    const res = await optimizePdf(scrubbed);
    return { result: res, outBytes: res.afterBytes };
  });
  rows.push(optRow);

  const header =
    'Operation'.padEnd(28) +
    'Time (ms)'.padStart(12) +
    'RSS (MB)'.padStart(12) +
    'Heap (MB)'.padStart(12) +
    'Output'.padStart(12);
  console.log(header);
  console.log('-'.repeat(header.length));

  for (const row of rows) {
    console.log(
      row.operation.padEnd(28) +
        row.durationMs.toFixed(2).padStart(12) +
        row.rssMb.toFixed(2).padStart(12) +
        row.heapMb.toFixed(2).padStart(12) +
        row.outputSize.padStart(12)
    );
  }

  const totalMs = rows.reduce((sum, r) => sum + r.durationMs, 0);
  const peakRss = Math.max(...rows.map((r) => r.rssMb));
  const peakHeap = Math.max(...rows.map((r) => r.heapMb));

  console.log('-'.repeat(header.length));
  console.log(
    `Summary: Total ${totalMs.toFixed(2)} ms | Peak RSS ${peakRss.toFixed(2)} MB | Peak Heap ${peakHeap.toFixed(2)} MB | Optimize delta ${optimized.savingsPercent}%`
  );
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
