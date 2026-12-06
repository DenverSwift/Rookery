import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { collectLinearChain, formatPlySan } from '../../utils/treeHelpers';
import { localizeVariationName } from '../../i18n/openingNames';
import { useAppStore } from '../../store/useAppStore';
import type { MoveTreeNode } from '../../types/chess';

interface MoveTreeRendererProps {
  nodes: MoveTreeNode[];
  activeNodeId: string | null;
  activePathIds: Set<string>;
  onSelectNode: (node: MoveTreeNode) => void;
  depth?: number;
}

export function MoveTreeRenderer({
  nodes,
  activeNodeId,
  activePathIds,
  onSelectNode,
  depth = 0,
}: MoveTreeRendererProps) {
  const [expandedOverflow, setExpandedOverflow] = useState(false);

  if (!nodes.length) return null;

  // Keep deep/wide trees crisp: show top N sibling branches first, with a "+N" expander,
  // while ALWAYS surfacing temporary off-book branches & active-path moves right at the top!
  const maxVisible = depth === 0 ? 8 : 5;
  const tempNodes = nodes.filter((n) => n.isTemp);
  const bookNodes = nodes.filter((n) => !n.isTemp);
  let visibleNodes: MoveTreeNode[];
  if (expandedOverflow || bookNodes.length <= maxVisible) {
    visibleNodes = [...tempNodes, ...bookNodes];
  } else {
    const baseSlice = bookNodes.slice(0, maxVisible);
    const baseIds = new Set(baseSlice.map((n) => n.id));
    const activeExtras = bookNodes.filter((n) => !baseIds.has(n.id) && activePathIds.has(n.id));
    visibleNodes = [...tempNodes, ...activeExtras, ...baseSlice];
  }
  const hiddenCount = nodes.length - visibleNodes.length;

  return (
    <div className={`flex flex-col gap-2.5 ${depth > 0 ? 'ml-3.5 border-l-2 border-[#3b4457] pl-4' : ''}`}>
      {visibleNodes.map((startNode) => {
        const { chain, tailChildren } = collectLinearChain(startNode);
        const chainHasActive = chain.some((n) => activePathIds.has(n.id));
        const hasVisibleChildren =
          tailChildren.length > 0 && (depth < 2 || chainHasActive || tailChildren.some((c) => c.isTemp));

        return (
          <BranchRow
            key={startNode.id}
            chain={chain}
            tailChildren={tailChildren}
            defaultExpanded={hasVisibleChildren}
            activeNodeId={activeNodeId}
            activePathIds={activePathIds}
            onSelectNode={onSelectNode}
            depth={depth}
          />
        );
      })}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpandedOverflow(true)}
          className="self-start rounded-lg bg-[#242934] px-3 py-1.5 text-xs font-extrabold text-[#98a4b8] hover:bg-[#2e3442] hover:text-white"
        >
          + {hiddenCount}
        </button>
      )}
    </div>
  );
}

interface BranchRowProps {
  chain: MoveTreeNode[];
  tailChildren: MoveTreeNode[];
  defaultExpanded: boolean;
  activeNodeId: string | null;
  activePathIds: Set<string>;
  onSelectNode: (node: MoveTreeNode) => void;
  depth: number;
}

function BranchRow({
  chain,
  tailChildren,
  defaultExpanded,
  activeNodeId,
  activePathIds,
  onSelectNode,
  depth,
}: BranchRowProps) {
  const lang = useAppStore((s) => s.lang);
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const tailHasActive = tailChildren.some((c) => activePathIds.has(c.id));
  const isOpen = manualOpen ?? (defaultExpanded || tailHasActive);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {chain.map((node, idx) => {
          const isActive = node.id === activeNodeId;
          const isOnPath = activePathIds.has(node.id);
          const isTempInactive = Boolean(node.isTemp && !isOnPath);
          const badgeRating = node.rating ?? (node.isTemp ? undefined : 'book');

          return (
            <div key={node.id} className="flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-[#59647a]" strokeWidth={2.8} />}
              <button
                type="button"
                onClick={() => onSelectNode(node)}
                className={`group inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-left transition ${
                  isActive
                    ? 'border-[#81b64c] bg-[#33412d] text-white shadow-[0_3px_0_#4c7227]'
                    : node.isTemp
                      ? `border-dashed border-[#ffa459] bg-[#ffa459]/12 text-white ${
                          isTempInactive ? 'opacity-55 hover:opacity-100' : 'opacity-100'
                        }`
                      : isOnPath
                        ? 'border-[#81b64c]/55 bg-[#2e3830] text-white shadow-[0_3px_0_rgba(0,0,0,0.28)]'
                        : 'border-transparent bg-[#2e3442] text-white shadow-[0_3px_0_rgba(0,0,0,0.28)] hover:border-[#4b5569] hover:bg-[#384052]'
                }`}
              >
                {badgeRating && <MoveRatingBadge rating={badgeRating} size="sm" />}
                <span className="font-mono text-[15px] font-extrabold tracking-tight">
                  {formatPlySan(node.ply, node.san)}
                </span>
                {node.label && (
                  <span className="max-w-[200px] truncate rounded-md bg-black/25 px-2 py-0.5 text-xs font-extrabold text-[#c8d2e3]">
                    {localizeVariationName(node.label, lang)}
                  </span>
                )}
              </button>
            </div>
          );
        })}

        {tailChildren.length > 0 && !isOpen && (
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#242934] px-2.5 text-xs font-extrabold text-[#81b64c] hover:bg-[#2e3442]"
            title="Expand branch"
          >
            <span>+{tailChildren.length}</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.8} />
          </button>
        )}
      </div>

      {isOpen && tailChildren.length > 0 && (
        <MoveTreeRenderer
          nodes={tailChildren}
          activeNodeId={activeNodeId}
          activePathIds={activePathIds}
          onSelectNode={onSelectNode}
          depth={depth + 1}
        />
      )}
    </div>
  );
}
