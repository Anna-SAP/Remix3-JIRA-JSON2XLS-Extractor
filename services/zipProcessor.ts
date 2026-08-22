import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { KeyValuePair, ProcessingResult } from '../types';

// Constants defined in the Python script
const SKIP_PATTERNS = ["3420", "1250"];
const JIRA_PATTERN = /LOC-\d+\.zip$/i;

/**
 * Checks if a key should be skipped based on filtering rules.
 * Matches Python: `should_skip_key`
 */
const shouldSkipKey = (key: string): boolean => {
  return SKIP_PATTERNS.some(pattern => key.includes(pattern));
};

/**
 * Converts value to appropriate string representation.
 * Matches Python: `process_value`
 */
const processValue = (value: any): string => {
  if (value === null || value === undefined) {
    return "NULL";
  }
  return String(value);
};

/**
 * Recursively flattens JSON object into key-value pairs.
 * Matches Python: `flatten_json`
 */
const flattenJson = (data: any, pairs: Set<string>, prefix: string = ""): void => {
  if (typeof data !== 'object' || data === null) {
    // Base case for primitives if passed directly (though logic usually handles this in the loop)
    const processedVal = processValue(data);
    pairs.add(`${prefix}###${processedVal}`);
    return;
  }

  // Handle Arrays
  if (Array.isArray(data)) {
    data.forEach((item, i) => {
      const itemKey = `${prefix}[${i}]`;
      if (shouldSkipKey(itemKey)) return;

      if (typeof item === 'object' && item !== null) {
        flattenJson(item, pairs, itemKey);
      } else {
        const val = processValue(item);
        // Store as a delimited string to ensure uniqueness in Set matches Python's set of tuples
        pairs.add(`${itemKey}###${val}`);
      }
    });
    return;
  }

  // Handle Objects
  Object.keys(data).forEach(key => {
    const value = data[key];
    const currentKey = prefix ? `${prefix}.${key}` : key;

    if (shouldSkipKey(currentKey)) return;

    if (typeof value === 'object' && value !== null) {
      flattenJson(value, pairs, currentKey);
    } else {
      const val = processValue(value);
      pairs.add(`${currentKey}###${val}`);
    }
  });
};

export const processZipFile = async (file: File): Promise<ProcessingResult> => {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(file);
  const uniquePairs = new Set<string>(); // Stores "Key###Value" strings
  let jsonFilesFound = 0;

  // Determine output filename based on JIRA pattern logic
  let outputFilename = file.name.replace(/\.zip$/i, "") + "_JSON.xlsx";

  // Collect all JSON zip entries first
  const jsonEntries: { relativePath: string; zipEntry: JSZip.JSZipObject }[] = [];
  loadedZip.forEach((relativePath, zipEntry) => {
    if (!zipEntry.dir && relativePath.toLowerCase().endsWith('.json')) {
      jsonEntries.push({ relativePath, zipEntry });
    }
  });

  // Process sequentially to avoid OOM and CPU blocking
  for (let i = 0; i < jsonEntries.length; i++) {
    const { relativePath, zipEntry } = jsonEntries[i];
    try {
      const content = await zipEntry.async('string');
      const jsonData = JSON.parse(content);
      flattenJson(jsonData, uniquePairs);
      jsonFilesFound++;
    } catch (e: any) {
      let errorMsg = e.message || "未知错误";
      if (errorMsg.includes("Invalid string length") || errorMsg.includes("out of memory") || errorMsg.includes("allocation failed")) {
        errorMsg = "文件过大，浏览器内存不足，建议先按语言或模块拆分后再上传。";
      }
      console.warn(`Failed to parse JSON file: ${relativePath}`, errorMsg);
    }

    // Yield to the main thread every few files to prevent UI freezing (white screen)
    if (i % 10 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (jsonFilesFound === 0) {
    throw new Error("No JSON files found in the ZIP archive.");
  }

  if (uniquePairs.size === 0) {
    throw new Error("No valid JSON data found (or all data was filtered out).");
  }

  // Convert Set back to Array of Objects and Sort
  const sortedData: KeyValuePair[] = Array.from(uniquePairs)
    .map(pairStr => {
      const [Key, ...valParts] = pairStr.split('###');
      // Join back just in case the value contained the separator (highly unlikely but safe)
      return { Key, Value: valParts.join('###') };
    })
    .sort((a, b) => a.Key.localeCompare(b.Key)); // Sort by Key

  // Create Excel Workbook
  const worksheet = XLSX.utils.json_to_sheet(sortedData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Data");

  // Generate Excel Binary
  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], { type: 'application/octet-stream' });

  // Generate JSON Binary using chunked blob parts to avoid Invalid string length
  const jsonParts: string[] = ['[\n'];
  for (let i = 0; i < sortedData.length; i++) {
    jsonParts.push('  ' + JSON.stringify(sortedData[i]) + (i < sortedData.length - 1 ? ',\n' : '\n'));
    // Yield occasionally to prevent blocking on huge arrays
    if (i % 50000 === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
  }
  jsonParts.push(']');
  const jsonBlob = new Blob(jsonParts, { type: 'application/json' });

  return {
    blob,
    jsonBlob,
    data: sortedData,
    stats: {
      filesProcessed: jsonFilesFound,
      totalPairs: sortedData.length,
      outputFilename
    }
  };
};
