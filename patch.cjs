const fs = require('fs');
let content = fs.readFileSync('components/SearchPanel.tsx', 'utf8');

const target = `<div className="shrink-0">
          <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Search size={20} className="text-indigo-600" />
            Search & Context
          </h3>
          <p className="text-sm text-slate-500 mt-1">Search within processed values and extract contexts.</p>
        </div>
        {/* Controls */}
        <div className="shrink-0 flex flex-col md:flex-row gap-4 items-start md:items-center bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200">`;

const replacement = `{!hasSearchContent && (
          <div className="shrink-0">
            <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Search size={20} className="text-indigo-600" />
              Search & Context
            </h3>
            <p className="text-sm text-slate-500 mt-1">Search within processed values and extract contexts.</p>
          </div>
        )}
        {/* Controls */}
        <div className={\`shrink-0 flex flex-col md:flex-row items-start md:items-center bg-slate-50 rounded-xl border border-slate-200 \${hasSearchContent ? 'gap-2 p-2' : 'gap-4 p-3 sm:p-4'}\`}>`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync('components/SearchPanel.tsx', content);
  console.log("Patched!");
} else {
  console.log("Target not found");
}
