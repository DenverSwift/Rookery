import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { collectLinearChain, formatPlySan } from '../../utils/treeHelpers';
import { localizeVariationName } from '../../i18n/openingNames';
import { useAppStore } from '../../store/useAppStore';
import type { OpeningDifficultyMeta } from '../../data/openingDifficulty';
import type { MoveTreeNode } from '../../types/chess';

interface MoveTreeRendererProps {
  nodes: MoveTreeNode[];
  activeNodeId: string | null;
  activePathIds: Set<string>;
  accentMeta?: OpeningDifficultyMeta | null;
  onSelectNode: (node: MoveTreeNode) => void;
  onHoverNode?: (node: MoveTreeNode | null) => void;
  onDeleteTempNode?: (nodeId: string) => void;
  depth?: number;
}

export function MoveTreeRenderer({
  nodes,
  activeNodeId,
  activePathIds,
  accentMeta,
  onSelectNode,
  onHoverNode,
  onDeleteTempNode,
  depth = 0,
}: MoveTreeRendererProps) {
  const [expandedOverflow, setExpandedOverflow] = useState(false);

  if (!nodes.length) return null;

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
    <div className={`flex flex-col gap-2 ${depth > 0 ? 'ml-3 border-l-2 border-[#353e50] pl-3' : ''}`}>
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
            accentMeta={accentMeta}
            onSelectNode={onSelectNode}
            onHoverNode={onHoverNode}
            onDeleteTempNode={onDeleteTempNode}
            depth={depth}
          />
        );
      })}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpandedOverflow(true)}
          className="self-start rounded-lg bg-[#252b37] px-2.5 py-1 text-xs font-extrabold text-[#98a4b8] transition hover:bg-[#313847] hover:text-white"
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
  accentMeta?: OpeningDifficultyMeta | null;
  onSelectNode: (node: MoveTreeNode) => void;
  onHoverNode?: (node: MoveTreeNode | null) => void;
  onDeleteTempNode?: (nodeId: string) => void;
  depth: number;
}

function BranchRow({
  chain,
  tailChildren,
  defaultExpanded,
  activeNodeId,
  activePathIds,
  accentMeta,
  onSelectNode,
  onHoverNode,
  onDeleteTempNode,
  depth,
}: BranchRowProps) {
  const lang = useAppStore((s) => s.lang);
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const tailHasActive = tailChildren.some((c) => activePathIds.has(c.id));
  const isOpen = manualOpen ?? (defaultExpanded || tailHasActive);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {chain.map((node, idx) => {
          const isActive = node.id === activeNodeId;
          const isOnPath = activePathIds.has(node.id);
          const isTempInactive = Boolean(node.isTemp && !isOnPath);
          const isWhiteMove = node.ply % 2 === 1;
          // Show rating badge ONLY for engine-evaluated off-book moves (never spam book icons!)
          const nonBookRating = node.rating && node.rating !== 'book' ? node.rating : undefined;

          return (
            <div key={node.id} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#525d73]" strokeWidth={2.6} />}
              <div
                style={
                  isActive && accentMeta
                    ? {
                        borderColor: accentMeta.hex,
                        backgroundColor: accentMeta.activeRowBg,
                      }
                    : undefined
                }
                className={`inline-flex items-center rounded-xl border-2 transition ${
                  isActive
                    ? accentMeta
                      ? 'text-white'
                      : 'border-[#26c2a3] bg-[#223539] text-white'
                    : node.isTemp
                      ? `border-dashed border-[#ffa459]/75 bg-[#2a242d] text-[#ffd8b5] ${
                          isTempInactive ? 'opacity-65 hover:opacity-100' : 'opacity-100'
                        }`
                      : isOnPath
                        ? 'border-[#4f5d75] bg-[#2c3343] text-white'
                        : 'border-transparent bg-[#282e3b] text-[#e2e8f2] hover:bg-[#323949] hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onMouseEnter={() => onHoverNode?.(node)}
                  onMouseLeave={() => onHoverNode?.(null)}
                  onClick={() => {
                    onHoverNode?.(null);
                    onSelectNode(node);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-left"
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isWhiteMove
                        ? 'border border-[#cbd5e1] bg-[#f8fafc]'
                        : 'border-[1.5px] border-[#98a4b8] bg-[#14171f]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[13px] font-extrabold tracking-tight">
                    {formatPlySan(node.ply, node.san)}
                  </span>
                  {nonBookRating && <MoveRatingBadge rating={nonBookRating} size="xs" />}
                  {node.label && (
                    <span className="max-w-[180px] truncate rounded-md bg-black/25 px-1.5 py-0.5 text-[11px] font-bold text-[#c2cde0]">
                      {localizeVariationName(node.label, lang)}
                    </span>
                  )}
                </button>

                {node.isTemp && onDeleteTempNode && idx === 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onHoverNode?.(null);
                      onDeleteTempNode(node.id);
                    }}
                    className="mr-1 flex h-5 w-5 items-center justify-center rounded-md text-[#98a4b8] transition hover:bg-white/10 hover:text-white"
                    aria-label="Remove branch"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {tailChildren.length > 0 && !isOpen && (
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            style={accentMeta ? { color: accentMeta.textColor } : undefined}
            className={`inline-flex h-7 items-center gap-0.5 rounded-lg bg-[#242a36] px-2 text-xs font-extrabold transition hover:bg-[#2f3747] ${
              accentMeta ? '' : 'text-[#5ce1c6]'
            }`}
            title="Expand branch"
          >
            <span>+{tailChildren.length}</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.6} />
          </button>
        )}
      </div>

      {isOpen && tailChildren.length > 0 && (
        <MoveTreeRenderer
          nodes={tailChildren}
          activeNodeId={activeNodeId}
          activePathIds={activePathIds}
          accentMeta={accentMeta}
          onSelectNode={onSelectNode}
          onHoverNode={onHoverNode}
          onDeleteTempNode={onDeleteTempNode}
          depth={depth + 1}
        />
      )}
    </div>
  );
}
