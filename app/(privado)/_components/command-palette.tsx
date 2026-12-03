"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { searchEverything, type SearchResult } from "../busca/actions";
import { SearchIcon } from "./icons";

type Item = { id: string; group: string; title: string; subtitle?: string | null; href: string };

// Atalhos que aparecem com a busca vazia (ou que casam com o texto digitado).
const quickActions: Item[] = [
    { id: "q-novo-lead", group: "Ações", title: "Novo lead", href: "/leads/novo" },
    { id: "q-importar", group: "Ações", title: "Importar lista de prospecção", href: "/leads/importar" },
    { id: "q-proposta", group: "Ações", title: "Nova proposta", href: "/propostas/nova" },
    { id: "q-despesa", group: "Ações", title: "Nova despesa", href: "/financeiro/despesas?nova=1" },
    { id: "q-hoje", group: "Ir para", title: "Hoje", href: "/hoje" },
    { id: "q-pipeline", group: "Ir para", title: "Pipeline", href: "/pipeline" },
    { id: "q-leads", group: "Ir para", title: "Leads", href: "/leads" },
    { id: "q-propostas", group: "Ir para", title: "Propostas", href: "/propostas" },
    { id: "q-clientes", group: "Ir para", title: "Clientes", href: "/clientes" },
    { id: "q-resumo", group: "Ir para", title: "Financeiro: resumo do mês", href: "/financeiro" },
    { id: "q-receber", group: "Ir para", title: "Financeiro: a receber", href: "/financeiro/receber" },
    { id: "q-despesas", group: "Ir para", title: "Financeiro: despesas", href: "/financeiro/despesas" },
    { id: "q-planos", group: "Ir para", title: "Financeiro: planos mensais", href: "/financeiro/planos" },
    { id: "q-metas", group: "Ir para", title: "Financeiro: metas", href: "/financeiro/metas" },
];

const groupLabel: Record<SearchResult["kind"], string> = { lead: "Leads", client: "Clientes", proposal: "Propostas" };

function normalize(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
}

// Busca global (botão na barra do topo + atalho Ctrl/⌘ K). Feita com <dialog>, como a gaveta
// do mobile: o navegador cuida de Esc, foco preso e fundo inerte.
export function CommandPalette() {
    const router = useRouter();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState("");
    // Resultado guardado junto com o texto que o gerou: só aparece se ainda for o texto da caixa.
    const [results, setResults] = useState<{ query: string; items: SearchResult[]; failed: boolean } | null>(null);
    const listId = useId();
    const listRef = useRef<HTMLUListElement>(null);
    const [active, setActive] = useState(0);
    const [pending, startTransition] = useTransition();

    function open() {
        setQuery("");
        setResults(null);
        setActive(0);
        dialogRef.current?.showModal();
        inputRef.current?.focus();
    }

    function close() {
        dialogRef.current?.close();
    }

    // Ctrl+K / ⌘K abre de qualquer tela.
    useEffect(() => {
        function onKey(event: globalThis.KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                if (dialogRef.current?.open) close();
                else open();
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Busca no servidor com uma pausa curta depois da digitação (não dispara a cada tecla).
    useEffect(() => {
        const text = query.trim();
        if (text.length < 2) return;
        let stale = false;
        const timer = setTimeout(() => {
            startTransition(async () => {
                try {
                    const found = await searchEverything({ query: text });
                    if (!stale) setResults({ query: text, items: found, failed: false });
                } catch {
                    // Sessão expirada ou falha no banco: avisa aqui em vez de derrubar a tela.
                    if (!stale) setResults({ query: text, items: [], failed: true });
                }
                if (!stale) setActive(0);
            });
        }, 200);
        return () => {
            stale = true; // resposta que chegar depois de o texto mudar é descartada
            clearTimeout(timer);
        };
    }, [query]);

    const text = query.trim();
    const matchingActions = text
        ? quickActions.filter((action) => normalize(action.title).includes(normalize(text)))
        : quickActions;
    const current = text.length >= 2 && results?.query === text ? results : null;
    const found: Item[] = current
        ? current.items.map((result) => ({
                  id: `${result.kind}-${result.id}`,
                  group: groupLabel[result.kind],
                  title: result.title,
                  subtitle: result.subtitle,
                  href: result.href,
          }))
        : [];
    const items = [...found, ...matchingActions];

    // Mantém visível a opção escolhida pelas setas (a lista tem rolagem própria).
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active]);

    function go(item: Item) {
        close();
        router.push(item.href);
    }

    function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, items.length - 1));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
        } else if (event.key === "Enter" && items[active]) {
            event.preventDefault();
            go(items[active]);
        }
    }

    return (
        <>
            <button
                type="button"
                onClick={open}
                aria-label="Buscar"
                className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] backdrop-blur-md text-sm whitespace-nowrap text-admin-muted transition-colors hover:border-admin-muted/50 hover:text-admin-text sm:w-56 lg:w-72"
            >
                <SearchIcon className="size-4" />
                <span className="hidden sm:inline lg:hidden">Buscar…</span>
                <span className="hidden truncate lg:inline">Buscar lead, cliente, proposta…</span>
                <kbd className="ml-auto hidden rounded-md border border-white/10 bg-white/5 px-1.5 font-sans text-[11px] whitespace-nowrap lg:inline">
                    Ctrl K
                </kbd>
            </button>

            <dialog
                ref={dialogRef}
                aria-label="Busca"
                onClick={(event) => event.target === event.currentTarget && close()}
                className="mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/10 bg-admin-sidebar/95 backdrop-blur-xl p-0 text-admin-text shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
            >
                <div className="flex items-center gap-3 border-b border-admin-line px-4">
                    <SearchIcon className="size-4 shrink-0 text-admin-muted" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setActive(0);
                        }}
                        onKeyDown={onInputKey}
                        placeholder="Buscar ou ir para…"
                        aria-label="Buscar"
                        role="combobox"
                        aria-expanded={items.length > 0}
                        aria-controls={listId}
                        aria-autocomplete="list"
                        aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
                        className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-admin-muted sm:text-sm"
                    />
                    {pending && <span className="text-xs text-admin-muted">buscando…</span>}
                </div>

                <ul ref={listRef} id={listId} role="listbox" aria-label="Resultados" className="max-h-[50vh] overflow-y-auto p-2">
                    {current?.failed && (
                        <li role="alert" className="px-3 py-2 text-sm text-red-300">
                            Não foi possível buscar agora. Digite de novo para tentar; se continuar, recarregue a página.
                        </li>
                    )}
                    {current && !current.failed && !pending && found.length === 0 && (
                        <li className="px-3 py-2 text-sm text-admin-muted">Nada encontrado para “{text}”.</li>
                    )}
                    {items.map((item, index) => {
                        const header = index === 0 || items[index - 1].group !== item.group ? item.group : null;
                        return (
                            <li key={item.id} role="presentation">
                                {header && (
                                    <p className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wider text-admin-muted/70 uppercase">
                                        {header}
                                    </p>
                                )}
                                <button
                                    type="button"
                                    role="option"
                                    id={`${listId}-${index}`}
                                    data-index={index}
                                    tabIndex={-1}
                                    aria-selected={index === active}
                                    onMouseMove={() => setActive(index)}
                                    onClick={() => go(item)}
                                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                                        index === active ? "bg-admin-raised text-admin-text" : "text-admin-text/90"
                                    }`}
                                >
                                    <span className="min-w-0 truncate">{item.title}</span>
                                    {item.subtitle && (
                                        <span className="shrink-0 text-xs text-admin-muted">{item.subtitle}</span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </dialog>
        </>
    );
}
