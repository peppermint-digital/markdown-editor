import * as React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { remarkWikilinks, istExternerLink } from '../core/wikilinks';
import {
    Bold,
    Italic,
    Heading1,
    Heading2,
    Heading3,
    Link,
    Code,
    List,
    ListOrdered,
    Quote,
    Eye,
    EyeOff,
    Minus,
    Table,
    CheckSquare,
    Image,
    Terminal,
} from 'lucide-react';

import type { MarkdownEditorProps, FormatResult, TextareaState } from '../core/types';
import { defaultToolbar } from '../core/actions';
import { editorTexts, toolbarActionsFor } from '../core/i18n';
import { cn, baseStyles, fallbackStyles } from '../core/styles';
import {
    applyFormatAction,
    handleShortcut,
    handleTab,
    insertTextAtCursor,
    buildImageMarkdown,
} from '../core/formatting';
import type { VimEditorHandle } from './vim-editor';

export type { MarkdownEditorProps, ToolbarItem } from '../core/types';

// CodeMirror + Vim editor — lazy-loaded only when `vim` is enabled, so consumers
// that never opt in pay no bundle cost.
const VimEditor = React.lazy(
    () => import('@peppermint-digital/markdown-editor/react-vim')
);

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    bold: Bold,
    italic: Italic,
    h1: Heading1,
    h2: Heading2,
    h3: Heading3,
    link: Link,
    code: Code,
    codeblock: Code,
    ul: List,
    ol: ListOrdered,
    checklist: CheckSquare,
    quote: Quote,
    hr: Minus,
    table: Table,
    image: Image,
};

function getTextareaState(textarea: HTMLTextAreaElement, value: string) {
    return {
        value,
        selectionStart: textarea.selectionStart,
        selectionEnd: textarea.selectionEnd,
    };
}

function applyCursor(textarea: HTMLTextAreaElement, result: FormatResult) {
    requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(result.cursorStart, result.cursorEnd);
    });
}

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { node?: unknown; 'data-wikilink'?: string };

/** Link in the preview that asks `onLinkClick` first (0.5.0); external links stay with the browser. */
function makeLink(onLinkClick: React.RefObject<MarkdownEditorProps['onLinkClick']>) {
    return function PreviewLink({ node: _node, ...props }: LinkProps) {
        const target = props['data-wikilink'] ?? props.href ?? '';
        return (
            <a
                {...props}
                onClick={(event) => {
                    if (target === '' || istExternerLink(target)) {
                        return;
                    }
                    if (onLinkClick.current?.(target, event.nativeEvent)) {
                        event.preventDefault();
                    }
                }}
            />
        );
    };
}

export function MarkdownEditor({
    value,
    onChange,
    placeholder: placeholderProp,
    className,
    minHeight = '150px',
    preview: initialPreview = false,
    disabled = false,
    toolbar = defaultToolbar,
    toolbarClassName,
    textareaClassName,
    previewClassName,
    buttonClassName,
    buttonActiveClassName,
    onImageUpload,
    variant = 'shadcn',
    vim = false,
    onVimChange,
    vimStorageKey = 'md-editor:vim',
    wikilinks = false,
    onLinkClick,
    locale,
}: MarkdownEditorProps) {
    const texts = editorTexts(locale);
    const actions = React.useMemo(() => toolbarActionsFor(locale), [locale]);
    const placeholder = placeholderProp ?? texts.placeholder;
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);
    const vimRef = React.useRef<VimEditorHandle>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const onLinkClickRef = React.useRef(onLinkClick);
    onLinkClickRef.current = onLinkClick;
    const hasLinkClick = onLinkClick !== undefined;
    const previewComponents = React.useMemo(() => (hasLinkClick ? { a: makeLink(onLinkClickRef) } : undefined), [hasLinkClick]);
    const [showPreview, setShowPreview] = React.useState(
        initialPreview === true || initialPreview === 'split'
    );
    const [isSplit, setIsSplit] = React.useState(initialPreview === 'split');
    const [isUploading, setIsUploading] = React.useState(false);

    // The editor self-manages Vim mode: initial value comes from the `vim` prop,
    // but a persisted localStorage choice (set via the toolbar toggle) wins, so
    // the package stays drop-in without any backend wiring.
    const [vimEnabled, setVimEnabled] = React.useState<boolean>(() => {
        if (vimStorageKey && typeof window !== 'undefined') {
            const stored = window.localStorage.getItem(vimStorageKey);
            if (stored !== null) return stored === '1';
        }
        return vim;
    });

    const toggleVim = React.useCallback(() => {
        setVimEnabled((prev) => {
            const next = !prev;
            if (vimStorageKey && typeof window !== 'undefined') {
                window.localStorage.setItem(vimStorageKey, next ? '1' : '0');
            }
            onVimChange?.(next);
            return next;
        });
    }, [vimStorageKey, onVimChange]);

    const styles = variant === 'shadcn' ? baseStyles : fallbackStyles;

    // Editor-agnostic glue: the framework-neutral core/ formatting works on an
    // abstract {value, selectionStart, selectionEnd}. We read that from whichever
    // edit surface is active (textarea or CodeMirror) and write the result back.
    const readState = React.useCallback((): TextareaState | null => {
        if (vimEnabled) return vimRef.current?.getState() ?? null;
        const textarea = textareaRef.current;
        if (!textarea) return null;
        return getTextareaState(textarea, value);
    }, [vimEnabled, value]);

    const writeResult = React.useCallback(
        (result: FormatResult) => {
            if (vimEnabled) {
                // applyResult dispatches the change → CodeMirror's updateListener
                // fires onChange, so we must not call onChange a second time here.
                vimRef.current?.applyResult(result);
                return;
            }
            const textarea = textareaRef.current;
            if (!textarea) return;
            onChange(result.newValue);
            applyCursor(textarea, result);
        },
        [vimEnabled, onChange]
    );

    const handleImageUpload = React.useCallback(
        async (file: File) => {
            if (!onImageUpload) {
                const state = readState();
                if (!state) return;
                writeResult(insertTextAtCursor(state, buildImageMarkdown(file.name)));
                return;
            }

            setIsUploading(true);
            try {
                const url = await onImageUpload(file);
                const state = readState();
                if (!state) return;
                writeResult(insertTextAtCursor(state, buildImageMarkdown(file.name, url)));
            } catch (error) {
                console.error('Image upload failed:', error);
                const state = readState();
                if (!state) return;
                writeResult(insertTextAtCursor(state, `![${file.name}](upload-failed)`));
            } finally {
                setIsUploading(false);
            }
        },
        [onImageUpload, readState, writeResult]
    );

    const handleFileSelect = React.useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (file) handleImageUpload(file);
            e.target.value = '';
        },
        [handleImageUpload]
    );

    const applyFormat = React.useCallback(
        (item: string) => {
            const action = actions[item];
            if (!action) return;

            const state = readState();
            if (!state) return;

            const result = applyFormatAction(state, action, locale);

            if ('handler' in result && result.handler === 'image') {
                if (onImageUpload) {
                    fileInputRef.current?.click();
                } else {
                    writeResult(insertTextAtCursor(state, texts.imageTemplate, 2));
                }
                return;
            }

            const formatResult = 'handler' in result ? result.result : result;
            writeResult(formatResult);
        },
        [actions, locale, texts.imageTemplate, readState, writeResult, onImageUpload]
    );

    const handleKeyDown = React.useCallback(
        (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
            const textarea = textareaRef.current;
            if (!textarea) return;

            if (e.metaKey || e.ctrlKey) {
                const state = getTextareaState(textarea, value);
                const result = handleShortcut(state, e.key.toLowerCase(), locale);
                if (result) {
                    e.preventDefault();
                    if ('handler' in result) return;
                    onChange(result.newValue);
                    applyCursor(textarea, result);
                }
            }

            if (e.key === 'Tab') {
                e.preventDefault();
                const state = getTextareaState(textarea, value);
                const result = handleTab(state, e.shiftKey);
                if (result) {
                    onChange(result.newValue);
                    applyCursor(textarea, result);
                }
            }
        },
        [value, onChange, locale]
    );

    const handlePaste = React.useCallback(
        (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
            const items = e.clipboardData?.items;
            if (!items || !onImageUpload) return;

            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    e.preventDefault();
                    const file = item.getAsFile();
                    if (file) handleImageUpload(file);
                    return;
                }
            }
        },
        [onImageUpload, handleImageUpload]
    );

    const handleDrop = React.useCallback(
        (e: React.DragEvent<HTMLTextAreaElement>) => {
            if (!onImageUpload) return;
            const files = e.dataTransfer?.files;
            if (!files || files.length === 0) return;

            const file = files[0];
            if (file.type.startsWith('image/')) {
                e.preventDefault();
                handleImageUpload(file);
            }
        },
        [onImageUpload, handleImageUpload]
    );

    const togglePreview = () => {
        if (showPreview && isSplit) {
            setIsSplit(false);
        } else if (showPreview) {
            setShowPreview(false);
        } else {
            setShowPreview(true);
            setIsSplit(true);
        }
    };

    return (
        <div className={cn(styles.container, className)}>
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
            />

            <div className={cn(styles.toolbar, toolbarClassName)}>
                {toolbar.map((item) => {
                    if (item === 'preview') {
                        return (
                            <button
                                key={item}
                                type="button"
                                className={cn(
                                    styles.button,
                                    buttonClassName,
                                    showPreview && (buttonActiveClassName || styles.buttonActive)
                                )}
                                onClick={togglePreview}
                                disabled={disabled}
                                title={showPreview ? texts.hidePreview : texts.showPreview}
                            >
                                {showPreview ? (
                                    <EyeOff className="h-4 w-4" />
                                ) : (
                                    <Eye className="h-4 w-4" />
                                )}
                            </button>
                        );
                    }

                    if (item === 'vim') {
                        return (
                            <button
                                key={item}
                                type="button"
                                className={cn(
                                    styles.button,
                                    buttonClassName,
                                    vimEnabled &&
                                        (buttonActiveClassName || styles.buttonActive)
                                )}
                                onClick={toggleVim}
                                disabled={disabled}
                                title={vimEnabled ? texts.disableVim : texts.enableVim}
                                aria-pressed={vimEnabled}
                            >
                                <Terminal className="h-4 w-4" />
                            </button>
                        );
                    }

                    const Icon = iconMap[item];
                    if (!Icon) return null;

                    const action = actions[item];
                    const isImageUploading = item === 'image' && isUploading;

                    return (
                        <button
                            key={item}
                            type="button"
                            className={cn(styles.button, buttonClassName)}
                            onClick={() => applyFormat(item)}
                            disabled={disabled || isImageUploading}
                            title={action?.label}
                        >
                            <Icon className={cn('h-4 w-4', isImageUploading && 'animate-pulse')} />
                        </button>
                    );
                })}
            </div>

            <div className={cn('flex items-stretch', isSplit && showPreview && styles.divider)}>
                {(!showPreview || isSplit) && (
                    <div className={cn('flex-1 flex', isSplit && 'w-1/2')}>
                        {vimEnabled ? (
                            <React.Suspense
                                fallback={
                                    <div
                                        className={cn(styles.textarea, 'flex-1', textareaClassName)}
                                        style={{ minHeight }}
                                    />
                                }
                            >
                                <VimEditor
                                    ref={vimRef}
                                    value={value}
                                    onChange={onChange}
                                    placeholder={placeholder}
                                    minHeight={minHeight}
                                    disabled={disabled}
                                    className={cn('flex-1', textareaClassName)}
                                    onImageFile={onImageUpload ? handleImageUpload : undefined}
                                />
                            </React.Suspense>
                        ) : (
                            <textarea
                                ref={textareaRef}
                                value={value}
                                onChange={(e) => onChange(e.target.value)}
                                onKeyDown={handleKeyDown}
                                onPaste={handlePaste}
                                onDrop={handleDrop}
                                onDragOver={(e) => e.preventDefault()}
                                placeholder={placeholder}
                                disabled={disabled}
                                className={cn(styles.textarea, 'flex-1', textareaClassName)}
                                style={{ minHeight }}
                            />
                        )}
                    </div>
                )}

                {showPreview && (
                    <div
                        className={cn(
                            styles.preview,
                            isSplit && 'w-1/2',
                            previewClassName
                        )}
                        style={{ minHeight }}
                    >
                        {value ? (
                            <Markdown
                                remarkPlugins={wikilinks ? [remarkGfm, remarkWikilinks] : [remarkGfm]}
                                components={previewComponents}
                            >
                                {value}
                            </Markdown>
                        ) : (
                            <p className={styles.previewEmpty}>
                                {texts.previewEmpty}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default MarkdownEditor;
