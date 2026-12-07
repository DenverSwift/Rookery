import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { PieceGlyph } from '../chess/MoveChipCard';
import { parseSingleMoveSan } from '../chess/RichChessText';
import { collectLinearChain } from '../../utils/treeHelpers';
import { localizeVariationName } from '../../i18n/openingNames';
import { useAppStore } from '../../store/useAppStore';
import type { MoveTreeNode } from '../../types/chess';

interface MoveTreeRendererProps {
  nodes: MoveTreeNode[];
  activeNodeId: string | null;
  activePathIds: Set<string>;
  onSelectNode: (node: MoveTreeNode) => void;
  onHoverNode?: (node: MoveTreeNode | null) => void;
  onDeleteTempNode?: (nodeId: string) => void;
  depth?: number;
}

export function MoveTreeRenderer({
  nodes,
  activeNodeId,
  activePathIds,
  onSelectNode,
  onHoverNode,
  onDeleteTempNode,
  depth = 0,
}: MoveTreeRendererProps) {
  const lang = useAppStore((s) => s.lang);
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
    <div className={`flex flex-col gap-2 ${depth > 0 ? 'ml-3 border-l-2 border-[#2d3444] pl-3' : ''}`}>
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
          className="self-start rounded-xl bg-[#252b37] px-3 py-1.5 text-xs font-extrabold text-[#98a4b8] transition hover:bg-[#313847] hover:text-white"
        >
          {lang === 'ru'
            ? 'Показать все ветки'
            : lang === 'uk'
              ? 'Показати всі гілки'
              : 'Show all lines'}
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
  onSelectNode,
  onHoverNode,
  onDeleteTempNode,
  depth,
}: BranchRowProps) {
  const lang = useAppStore((s) => s.lang);
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const tailHasActive = tailChildren.some((c) => activePathIds.has(c.id));
  const chainHasActive = chain.some((n) => activePathIds.has(n.id));
  const isOpen = manualOpen ?? (defaultExpanded || chainHasActive || tailHasActive);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {chain.map((node, idx) => {
          const isActive = node.id === activeNodeId;
          const isOnPath = activePathIds.has(node.id);
          const isTempInactive = Boolean(node.isTemp && !isOnPath);
          const isWhiteMove = node.ply % 2 === 1;
          const moveNumber = Math.ceil(node.ply / 2);
          const numPrefix = isWhiteMove ? `${moveNumber}.` : `${moveNumber}...`;
          const parsed = parseSingleMoveSan(node.san, isWhiteMove ? 'white' : 'black');
          const piece = parsed?.piece ?? 'p';
          const moveBody = parsed?.displayBody ?? node.san;
          const nonBookRating = node.rating && node.rating !== 'book' ? node.rating : undefined;

          return (
            <div key={node.id} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#525d73]" strokeWidth={2.6} />}
              <div
                className={`inline-flex items-center rounded-xl transition ${
                  isActive
                    ? node.isTemp
                      ? 'bg-[#3d331d] text-[#ffe184] shadow-[0_2px_0_#211b0f]'
                      : 'bg-[#81b64c] text-white shadow-[0_2px_0_#5c8a31]'
                    : node.isTemp
                      ? `bg-[#332d1e] text-[#f7d875] ${
                          isTempInactive ? 'opacity-70 hover:opacity-100' : 'opacity-100'
                        }`
                      : isOnPath
                        ? 'bg-[#343c4e] text-white'
                        : 'bg-[#262c38] text-[#e2e8f2] hover:bg-[#31394a] hover:text-white'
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
                    className={`font-mono text-[11.5px] font-bold ${
                      isActive && !node.isTemp ? 'text-white/85' : 'text-[#8c98ae]'
                    }`}
                  >
                    {numPrefix}
                  </span>

                  {/* Crisp chess piece figure tile (White vs Black piece, zero dots!) */}
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] ${
                      isWhiteMove
                        ? 'bg-[#eef2f7] text-[#181c24]'
                        : 'bg-[#141821] text-[#f1f5f9]'
                    }`}
                    aria-hidden="true"
                  >
                    <PieceGlyph piece={piece} size={14} />
                  </span>

                  <span className="font-mono text-[13px] font-extrabold tracking-tight">
                    {moveBody}
                  </span>

                  {nonBookRating && <MoveRatingBadge rating={nonBookRating} size="xs" />}

                  {node.label && (
                    <span
                      className={`max-w-[180px] truncate rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                        isActive
                          ? 'bg-black/20 text-white'
                          : 'bg-[#1b1f27] text-[#c2cde0]'
                      }`}
                    >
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
                    className={`mr-1 flex h-5 w-5 items-center justify-center rounded-md transition ${
                      isActive
                        ? 'text-white/80 hover:bg-black/20 hover:text-white'
                        : 'text-[#d9b672] hover:bg-black/25 hover:text-white'
                    }`}
                    aria-label="Remove branch"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {tailChildren.length > 0 && (
          <button
            type="button"
            onClick={() => setManualOpen(!isOpen)}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#242a36] text-[#98a4b8] transition hover:bg-[#313847] hover:text-white"
            aria-label={isOpen ? 'Collapse branch' : 'Expand branch'}
            title={
              isOpen
                ? lang === 'ru'
                  ? 'Свернуть продолжения'
                  : lang === 'uk'
                    ? 'Згорнути продовження'
                    : 'Collapse continuations'
                : lang === 'ru'
                  ? 'Раскрыть продолжения'
                  : lang === 'uk'
                    ? 'Розкрити продовження'
                    : 'Expand continuations'
            }
          >
            <ChevronRight
              className={`h-4 w-4 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
              strokeWidth={2.6}
            />
          </button>
        )}
      </div>

      {isOpen && tailChildren.length > 0 && (
        <MoveTreeRenderer
          nodes={tailChildren}
          activeNodeId={activeNodeId}
          activePathIds={activePathIds}
          onSelectNode={onSelectNode}
          onHoverNode={onHoverNode}
          onDeleteTempNode={onDeleteTempNode}
          depth={depth + 1}
        />
      )}
    </div>
  );
}
