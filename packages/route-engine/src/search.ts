import type { SearchResponse, SearchNodeResult } from '@vein-taxi/contracts';
import { ANATOMICAL_NODE_LIST, CATALOG_ORGANS } from '@vein-taxi/anatomy';

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().trim().replace(/[_-]+/g,' ');
const entries = ANATOMICAL_NODE_LIST.filter(n => n.searchable !== false).map(node => {
  const organ = CATALOG_ORGANS.find(o => o.primaryNodeId === node.id);
  const aliases = [...new Set([...(node.aliases ?? []),...organ?.aliases ?? []])];
  const fields = [node.nameZh,node.storyNameZh,node.nameEn,node.id,node.uberonId,node.fmaId,
    organ?.id,organ?.uberonId,organ?.fmaId,...aliases,node.organId].filter((x): x is string => !!x);
  return { node, aliases, fields:fields.map(raw => ({raw,key:normalize(raw)})) };
});

export function searchAnatomicalNodes(query: string, limit = 16): SearchResponse {
  const q = normalize(query);
  const tokens = q.split(/\s+/);
  const results: SearchNodeResult[] = [];
  for (const {node,aliases,fields} of entries) {
    let score = 0, matchedAlias: string | undefined;
    if (q) {
      for (const {raw,key} of fields) {
        const rank = key === q ? 500 : key.startsWith(q) ? 350 : key.includes(q) ? 220 : 0;
        if (rank > score) { score = rank; matchedAlias = raw; }
      }
      if (!score && tokens.every(t => fields.some(f => f.key.includes(t)))) score = 100;
      if (!score) continue;
    }
    const {id:nodeId,nameZh,storyNameZh,nameEn,kind,region,organId,uberonId,fmaId} = node;
    results.push({nodeId,nameZh,storyNameZh,nameEn,kind,region,organId,uberonId,fmaId,
      aliases:[...aliases],matchedAlias,score:score+(node.popularity ?? 0)});
  }
  results.sort((a,b) => b.score-a.score);
  return {query,total:results.length,results:results.slice(0,Math.max(0,limit))};
}
