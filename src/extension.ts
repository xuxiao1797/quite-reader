import * as vscode from 'vscode';
import * as path from 'path';

type Book = {
	id: string;
	title: string;
	content: string;
	addedAt: number;
};

const BOOKS_KEY = 'quiteReader.books';
const CURRENT_BOOK_KEY = 'quiteReader.currentBookId';
const PROGRESS_KEY = 'quiteReader.progressByBookId';
const FONT_SIZE_KEY = 'quiteReader.fontSize';
const LOG_FONT_SIZE_KEY = 'quiteReader.logFontSize';
const HIGHLIGHT_KEY = 'quiteReader.novelHighlightBackground';
const NOVEL_DENSITY_KEY = 'quiteReader.novelDensityPercent';
const FAKE_ERROR_LANG_KEY = 'quiteReader.fakeErrorLanguage';
const NOVEL_LINES_PER_PAGE_KEY = 'quiteReader.novelLinesPerPage';
const NOVEL_TEXT_COLOR_KEY = 'quiteReader.novelTextColor';
const NOVEL_MAX_CHARS_PER_SEGMENT_KEY = 'quiteReader.novelMaxCharsPerSegment';
const AUTO_SCROLL_ENABLED_KEY = 'quiteReader.autoScrollEnabled';
const AUTO_SCROLL_SPEED_KEY = 'quiteReader.autoScrollSpeedPxPerSec';
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_LOG_FONT_SIZE = 13;
const DEFAULT_NOVEL_DENSITY_PERCENT = 50;
const DEFAULT_NOVEL_LINES_PER_PAGE = 6;
const DEFAULT_NOVEL_MAX_CHARS_PER_SEGMENT = 100;
const DEFAULT_AUTO_SCROLL_ENABLED = false;
const DEFAULT_AUTO_SCROLL_SPEED_PX_PER_SEC = 30;

type FakeErrorLanguage = 'debug' | 'python' | 'java' | 'cpp' | 'javascript';

const READER_VIEW_ID = 'quiteReader.reader';
const READER_CONTAINER_ID = 'quiteReader';

export function activate(context: vscode.ExtensionContext) {
	const readerSidebar = new ReaderSidebarProvider(context);

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(READER_VIEW_ID, readerSidebar, {
			webviewOptions: { retainContextWhenHidden: true }
		}),
		vscode.commands.registerCommand('quite-reader.openPanel', async () => {
			await vscode.commands.executeCommand(`workbench.view.extension.${READER_CONTAINER_ID}`);
			readerSidebar.reveal();
		}),
		vscode.commands.registerCommand('quite-reader.importBooks', async () => {
			await importBooks(context);
			await readerSidebar.refresh();
		}),
		vscode.commands.registerCommand('quite-reader.listBooks', async () => {
			await listBooks(context);
		}),
		vscode.commands.registerCommand('quite-reader.selectBook', async () => {
			await selectBook(context);
			await readerSidebar.refresh();
		}),
		vscode.commands.registerCommand('quite-reader.deleteBook', async () => {
			await deleteBook(context);
			await readerSidebar.refresh();
		}),
		vscode.commands.registerCommand('quite-reader.setFontSize', async () => {
			await setFontSize(context);
			await readerSidebar.refresh();
		}),
		vscode.commands.registerCommand('quite-reader.prevPage', async () => {
			await readerSidebar.goPrevPage();
		}),
		vscode.commands.registerCommand('quite-reader.nextPage', async () => {
			await readerSidebar.goNextPage();
		})
	);
}

export function deactivate() {}

function getBooks(context: vscode.ExtensionContext): Book[] {
	return context.globalState.get<Book[]>(BOOKS_KEY, []);
}

async function setBooks(context: vscode.ExtensionContext, books: Book[]): Promise<void> {
	await context.globalState.update(BOOKS_KEY, books);
}

function getCurrentBookId(context: vscode.ExtensionContext): string | undefined {
	return context.globalState.get<string>(CURRENT_BOOK_KEY);
}

async function setCurrentBookId(context: vscode.ExtensionContext, bookId: string | undefined): Promise<void> {
	await context.globalState.update(CURRENT_BOOK_KEY, bookId);
}

function getProgressMap(context: vscode.ExtensionContext): Record<string, number> {
	return context.globalState.get<Record<string, number>>(PROGRESS_KEY, {});
}

async function setProgress(context: vscode.ExtensionContext, bookId: string, page: number): Promise<void> {
	const progressMap = getProgressMap(context);
	progressMap[bookId] = page;
	await context.globalState.update(PROGRESS_KEY, progressMap);
}

function getFontSize(context: vscode.ExtensionContext): number {
	return context.globalState.get<number>(FONT_SIZE_KEY, DEFAULT_FONT_SIZE);
}

async function setFontSizeValue(context: vscode.ExtensionContext, size: number): Promise<void> {
	const next = Math.max(12, Math.min(32, size));
	await context.globalState.update(FONT_SIZE_KEY, next);
}

function getLogFontSize(context: vscode.ExtensionContext): number {
	return context.globalState.get<number>(LOG_FONT_SIZE_KEY, DEFAULT_LOG_FONT_SIZE);
}

async function setLogFontSizeValue(context: vscode.ExtensionContext, size: number): Promise<void> {
	const next = Math.max(10, Math.min(28, size));
	await context.globalState.update(LOG_FONT_SIZE_KEY, next);
}

function getNovelHighlightBackground(context: vscode.ExtensionContext): boolean {
	// 第一次进入默认关闭高亮背景（已有设置的不受影响）
	return context.globalState.get<boolean>(HIGHLIGHT_KEY, false);
}

async function setNovelHighlightBackground(context: vscode.ExtensionContext, enabled: boolean): Promise<void> {
	await context.globalState.update(HIGHLIGHT_KEY, enabled);
}

function getNovelDensityPercent(context: vscode.ExtensionContext): number {
	const v = context.globalState.get<number>(NOVEL_DENSITY_KEY, DEFAULT_NOVEL_DENSITY_PERCENT);
	return Math.max(0, Math.min(100, Math.round(v)));
}

async function setNovelDensityPercent(context: vscode.ExtensionContext, percent: number): Promise<void> {
	await context.globalState.update(NOVEL_DENSITY_KEY, Math.max(0, Math.min(100, Math.round(percent))));
}

function getFakeErrorLanguage(context: vscode.ExtensionContext): FakeErrorLanguage {
	const v = context.globalState.get<string>(FAKE_ERROR_LANG_KEY, 'debug');
	if (v === 'python' || v === 'java' || v === 'cpp' || v === 'javascript' || v === 'debug') {
		return v;
	}
	return 'debug';
}

async function setFakeErrorLanguage(context: vscode.ExtensionContext, lang: FakeErrorLanguage): Promise<void> {
	await context.globalState.update(FAKE_ERROR_LANG_KEY, lang);
}

function getNovelLinesPerPage(context: vscode.ExtensionContext): number {
	const v = context.globalState.get<number>(NOVEL_LINES_PER_PAGE_KEY, DEFAULT_NOVEL_LINES_PER_PAGE);
	return Math.max(1, Math.min(50, Math.round(v)));
}

async function setNovelLinesPerPage(context: vscode.ExtensionContext, n: number): Promise<void> {
	await context.globalState.update(NOVEL_LINES_PER_PAGE_KEY, Math.max(1, Math.min(50, Math.round(n))));
}

function getNovelMaxCharsPerSegment(context: vscode.ExtensionContext): number {
	const v = context.globalState.get<number>(NOVEL_MAX_CHARS_PER_SEGMENT_KEY, DEFAULT_NOVEL_MAX_CHARS_PER_SEGMENT);
	return Math.max(20, Math.min(500, Math.round(v)));
}

async function setNovelMaxCharsPerSegment(context: vscode.ExtensionContext, n: number): Promise<void> {
	await context.globalState.update(NOVEL_MAX_CHARS_PER_SEGMENT_KEY, Math.max(20, Math.min(500, Math.round(n))));
}

function getAutoScrollEnabled(context: vscode.ExtensionContext): boolean {
	return context.globalState.get<boolean>(AUTO_SCROLL_ENABLED_KEY, DEFAULT_AUTO_SCROLL_ENABLED);
}

async function setAutoScrollEnabled(context: vscode.ExtensionContext, enabled: boolean): Promise<void> {
	await context.globalState.update(AUTO_SCROLL_ENABLED_KEY, enabled);
}

function getAutoScrollSpeedPxPerSec(context: vscode.ExtensionContext): number {
	const v = context.globalState.get<number>(AUTO_SCROLL_SPEED_KEY, DEFAULT_AUTO_SCROLL_SPEED_PX_PER_SEC);
	return Math.max(5, Math.min(300, Math.round(v)));
}

async function setAutoScrollSpeedPxPerSec(context: vscode.ExtensionContext, speed: number): Promise<void> {
	await context.globalState.update(AUTO_SCROLL_SPEED_KEY, Math.max(5, Math.min(300, Math.round(speed))));
}

/** 空字符串表示跟随主题（不覆盖 color） */
function getNovelTextColor(context: vscode.ExtensionContext): string {
	return context.globalState.get<string>(NOVEL_TEXT_COLOR_KEY, '');
}

function normalizeNovelTextColorHex(input: string): string | undefined {
	const t = input.trim();
	if (!t) {
		return undefined;
	}
	if (/^#[0-9A-Fa-f]{6}$/.test(t)) {
		return t.toLowerCase();
	}
	if (/^#[0-9A-Fa-f]{3}$/.test(t)) {
		const r = t[1];
		const g = t[2];
		const b = t[3];
		return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
	}
	return undefined;
}

async function setNovelTextColor(context: vscode.ExtensionContext, colorOrEmpty: string): Promise<void> {
	const t = colorOrEmpty.trim();
	if (!t) {
		await context.globalState.update(NOVEL_TEXT_COLOR_KEY, '');
		return;
	}
	const hex = normalizeNovelTextColorHex(t);
	if (hex) {
		await context.globalState.update(NOVEL_TEXT_COLOR_KEY, hex);
	}
}

function normalizeText(content: string): string {
	return content.replace(/\r\n/g, '\n').trim();
}

function splitLongLine(line: string, maxChars: number): string[] {
	const trimmed = line.trim();
	if (!trimmed) {
		return [];
	}

	// Array.from 以“字符”维度切分（避免把 emoji/代理对拆坏）
	const chars = Array.from(trimmed);
	if (chars.length <= maxChars) {
		return [trimmed];
	}

	const parts: string[] = [];
	for (let i = 0; i < chars.length; i += maxChars) {
		const seg = chars.slice(i, i + maxChars).join('').trim();
		if (seg) {
			parts.push(seg);
		}
	}
	return parts;
}

function splitNovelLines(content: string, maxCharsPerSegment: number): string[] {
	const maxChars = Math.max(1, Math.round(maxCharsPerSegment));
	const rawLines = normalizeText(content)
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.length > 0);

	const out: string[] = [];
	for (const line of rawLines) {
		out.push(...splitLongLine(line, maxChars));
	}
	return out;
}

function randomId(): string {
	return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function importBooks(context: vscode.ExtensionContext): Promise<void> {
	const uris = await vscode.window.showOpenDialog({
		canSelectMany: true,
		canSelectFiles: true,
		canSelectFolders: false,
		filters: { Text: ['txt'] },
		openLabel: '导入小说'
	});

	if (!uris || uris.length === 0) {
		return;
	}

	const oldBooks = getBooks(context);
	const oldByTitle = new Map(oldBooks.map((b) => [b.title, b]));
	const imported: Book[] = [];

	for (const uri of uris) {
		try {
			const buffer = await vscode.workspace.fs.readFile(uri);
			const title = path.basename(uri.fsPath);
			const content = normalizeText(Buffer.from(buffer).toString('utf8'));

			if (!content) {
				continue;
			}

			const existing = oldByTitle.get(title);
			if (existing) {
				imported.push({ ...existing, content, addedAt: Date.now() });
			} else {
				imported.push({ id: randomId(), title, content, addedAt: Date.now() });
			}
		} catch (error) {
			vscode.window.showWarningMessage(`读取失败: ${uri.fsPath} (${String(error)})`);
		}
	}

	if (imported.length === 0) {
		vscode.window.showWarningMessage('未导入有效 txt 内容。');
		return;
	}

	const mergedById = new Map<string, Book>();
	for (const book of oldBooks) {
		mergedById.set(book.id, book);
	}
	for (const book of imported) {
		mergedById.set(book.id, book);
	}

	const mergedBooks = [...mergedById.values()].sort((a, b) => b.addedAt - a.addedAt);
	await setBooks(context, mergedBooks);

	if (!getCurrentBookId(context) && mergedBooks.length > 0) {
		await setCurrentBookId(context, mergedBooks[0].id);
	}

	vscode.window.showInformationMessage(`已导入 ${imported.length} 本小说。`);
}

async function listBooks(context: vscode.ExtensionContext): Promise<void> {
	const books = getBooks(context);
	const currentId = getCurrentBookId(context);
	if (books.length === 0) {
		vscode.window.showInformationMessage('当前还没有小说，请先导入 txt 文件。');
		return;
	}

	const items = books.map((book) => {
		const lines = splitNovelLines(book.content, getNovelMaxCharsPerSegment(context)).length;
		const currentMark = book.id === currentId ? ' (当前)' : '';
		return `${book.title}${currentMark} - ${lines} 行`;
	});

	await vscode.window.showQuickPick(items, {
		title: '小说列表',
		placeHolder: '仅查看列表'
	});
}

async function selectBook(context: vscode.ExtensionContext): Promise<void> {
	const books = getBooks(context);
	if (books.length === 0) {
		vscode.window.showInformationMessage('当前还没有小说，请先导入 txt 文件。');
		return;
	}

	const pick = await vscode.window.showQuickPick(
		books.map((book) => ({
			label: book.title,
			description: `${splitNovelLines(book.content, getNovelMaxCharsPerSegment(context)).length} 行`,
			id: book.id
		})),
		{ title: '选择当前小说' }
	);

	if (!pick) {
		return;
	}

	await setCurrentBookId(context, pick.id);
	vscode.window.showInformationMessage(`已选择: ${pick.label}`);
}

async function deleteBook(context: vscode.ExtensionContext): Promise<void> {
	const books = getBooks(context);
	if (books.length === 0) {
		vscode.window.showInformationMessage('当前还没有小说。');
		return;
	}

	const pick = await vscode.window.showQuickPick(
		books.map((book) => ({
			label: book.title,
			id: book.id
		})),
		{ title: '删除小说' }
	);

	if (!pick) {
		return;
	}

	const confirm = await vscode.window.showWarningMessage(`确认删除《${pick.label}》？`, { modal: true }, '删除');
	if (confirm !== '删除') {
		return;
	}

	const nextBooks = books.filter((book) => book.id !== pick.id);
	await setBooks(context, nextBooks);

	if (getCurrentBookId(context) === pick.id) {
		await setCurrentBookId(context, nextBooks[0]?.id);
	}

	vscode.window.showInformationMessage(`已删除: ${pick.label}`);
}

async function setFontSize(context: vscode.ExtensionContext): Promise<void> {
	const current = getFontSize(context);
	const input = await vscode.window.showInputBox({
		title: '设置阅读字体大小',
		value: String(current),
		placeHolder: '输入 12-32 之间的数字',
		validateInput: (value) => {
			const n = Number(value);
			if (!Number.isFinite(n) || !Number.isInteger(n)) {
				return '请输入整数';
			}
			if (n < 12 || n > 32) {
				return '范围必须在 12-32';
			}
			return null;
		}
	});

	if (!input) {
		return;
	}

	await setFontSizeValue(context, Number(input));
	vscode.window.showInformationMessage(`字体大小已设置为 ${input}px`);
}

class ReaderSidebarProvider implements vscode.WebviewViewProvider {
	private view?: vscode.WebviewView;
	private uiMode: 'reader' | 'settings' = 'reader';

	constructor(private readonly context: vscode.ExtensionContext) {}

	resolveWebviewView(webviewView: vscode.WebviewView): void {
		this.view = webviewView;
		webviewView.webview.options = { enableScripts: true };
		webviewView.webview.onDidReceiveMessage(async (msg) => {
			if (!msg || typeof msg !== 'object') {
				return;
			}
			const type = String((msg as { type?: unknown }).type ?? '');
			if (type === 'next') {
				await this.goNextPage();
			} else if (type === 'prev') {
				await this.goPrevPage();
			} else if (type === 'openSettings') {
				this.uiMode = 'settings';
				await this.refresh();
			} else if (type === 'closeSettings') {
				this.uiMode = 'reader';
				await this.refresh();
			} else if (type === 'setHighlight') {
				const enabled = Boolean((msg as { enabled?: unknown }).enabled);
				await setNovelHighlightBackground(this.context, enabled);
				await this.refresh();
			} else if (type === 'setNovelDensity') {
				const raw = Number((msg as { value?: unknown }).value);
				if (Number.isFinite(raw)) {
					await setNovelDensityPercent(this.context, raw);
				}
				await this.refresh();
			} else if (type === 'setFakeErrorLanguage') {
				const v = String((msg as { value?: unknown }).value ?? '');
				if (v === 'debug' || v === 'python' || v === 'java' || v === 'cpp' || v === 'javascript') {
					await setFakeErrorLanguage(this.context, v);
				}
				await this.refresh();
			} else if (type === 'setNovelLinesPerPage') {
				const raw = Number((msg as { value?: unknown }).value);
				if (Number.isFinite(raw)) {
					await setNovelLinesPerPage(this.context, raw);
				}
				await this.refresh();
			} else if (type === 'gotoPage') {
				const raw = Number((msg as { page?: unknown }).page);
				if (Number.isFinite(raw)) {
					await this.goToPage(raw);
				}
			} else if (type === 'setNovelTextColor') {
				const v = String((msg as { value?: unknown }).value ?? '');
				await setNovelTextColor(this.context, v);
				await this.refresh();
			} else if (type === 'setNovelMaxCharsPerSegment') {
				const raw = Number((msg as { value?: unknown }).value);
				if (Number.isFinite(raw)) {
					await setNovelMaxCharsPerSegment(this.context, raw);
				}
				await this.refresh();
			} else if (type === 'setAutoScrollEnabled') {
				const enabled = Boolean((msg as { enabled?: unknown }).enabled);
				await setAutoScrollEnabled(this.context, enabled);
				await this.refresh();
			} else if (type === 'setAutoScrollSpeed') {
				const raw = Number((msg as { value?: unknown }).value);
				if (Number.isFinite(raw)) {
					await setAutoScrollSpeedPxPerSec(this.context, raw);
				}
				await this.refresh();
			} else if (type === 'selectBook') {
				await selectBook(this.context);
				await this.refresh();
			} else if (type === 'importBooks') {
				await importBooks(this.context);
				await this.refresh();
			} else if (type === 'fontPlus') {
				await setFontSizeValue(this.context, getFontSize(this.context) + 1);
				await this.refresh();
			} else if (type === 'fontMinus') {
				await setFontSizeValue(this.context, getFontSize(this.context) - 1);
				await this.refresh();
			} else if (type === 'logFontPlus') {
				await setLogFontSizeValue(this.context, getLogFontSize(this.context) + 1);
				await this.refresh();
			} else if (type === 'logFontMinus') {
				await setLogFontSizeValue(this.context, getLogFontSize(this.context) - 1);
				await this.refresh();
			} else if (type === 'deleteBook') {
				await deleteBook(this.context);
				await this.refresh();
			}
		});
		webviewView.onDidDispose(() => {
			this.view = undefined;
			this.uiMode = 'reader';
		});
		void this.refresh();
	}

	reveal(): void {
		this.view?.show?.(true);
	}

	async refresh(): Promise<void> {
		if (!this.view) {
			return;
		}

		const books = getBooks(this.context);
		const currentBook = this.getCurrentBook(books);
		const fontSize = getFontSize(this.context);
		const logFontSize = getLogFontSize(this.context);
		const highlight = getNovelHighlightBackground(this.context);
		const novelDensity = getNovelDensityPercent(this.context);
		const fakeLang = getFakeErrorLanguage(this.context);
		const novelLinesPerPage = getNovelLinesPerPage(this.context);
		const novelTextColor = getNovelTextColor(this.context);
		const novelMaxCharsPerSegment = getNovelMaxCharsPerSegment(this.context);
		const autoScrollEnabled = getAutoScrollEnabled(this.context);
		const autoScrollSpeed = getAutoScrollSpeedPxPerSec(this.context);

		this.view.webview.html = this.renderHtml(
			currentBook,
			fontSize,
			logFontSize,
			highlight,
			novelDensity,
			fakeLang,
			novelLinesPerPage,
			novelTextColor,
			novelMaxCharsPerSegment,
			autoScrollEnabled,
			autoScrollSpeed,
			this.uiMode
		);
	}

	private getCurrentBook(books: Book[]): Book | undefined {
		if (books.length === 0) {
			return undefined;
		}

		const currentId = getCurrentBookId(this.context);
		if (!currentId) {
			return books[0];
		}

		return books.find((b) => b.id === currentId) ?? books[0];
	}

	private async changePage(step: number): Promise<void> {
		const books = getBooks(this.context);
		const book = this.getCurrentBook(books);
		if (!book) {
			return;
		}

		const lines = splitNovelLines(book.content, getNovelMaxCharsPerSegment(this.context));
		const perPage = getNovelLinesPerPage(this.context);
		const totalPages = Math.max(1, Math.ceil(lines.length / perPage));
		const progress = getProgressMap(this.context)[book.id] ?? 0;
		const next = Math.min(totalPages - 1, Math.max(0, progress + step));
		await setProgress(this.context, book.id, next);
		await this.refresh();
	}

	/** 快捷键：回到阅读视图并上一页，翻页后内容从顶部开始 */
	async goPrevPage(): Promise<void> {
		this.uiMode = 'reader';
		await this.changePage(-1);
	}

	/** 快捷键：回到阅读视图并下一页，翻页后内容从顶部开始 */
	async goNextPage(): Promise<void> {
		this.uiMode = 'reader';
		await this.changePage(1);
	}

	/** 跳转到指定页（从 1 开始计数），并回到阅读视图 */
	async goToPage(oneBasedPage: number): Promise<void> {
		this.uiMode = 'reader';
		const books = getBooks(this.context);
		const book = this.getCurrentBook(books);
		if (!book) {
			await this.refresh();
			return;
		}

		const lines = splitNovelLines(book.content, getNovelMaxCharsPerSegment(this.context));
		const perPage = getNovelLinesPerPage(this.context);
		const totalPages = Math.max(1, Math.ceil(lines.length / perPage));
		const target = Math.floor(oneBasedPage);
		const p0 = Math.min(totalPages - 1, Math.max(0, target - 1));
		await setProgress(this.context, book.id, p0);
		await this.refresh();
	}

	private renderHtml(
		book: Book | undefined,
		fontSize: number,
		logFontSize: number,
		highlight: boolean,
		novelDensityPercent: number,
		fakeErrorLanguage: FakeErrorLanguage,
		novelLinesPerPage: number,
		novelTextColorStored: string,
		novelMaxCharsPerSegment: number,
		autoScrollEnabled: boolean,
		autoScrollSpeedPxPerSec: number,
		uiMode: 'reader' | 'settings'
	): string {
		const novelLineClass = highlight ? 'novel novel-hi' : 'novel novel-plain';
		const perPage = Math.max(1, novelLinesPerPage);

		let page = 0;
		let totalPages = 1;
		let body = '';
		let metaLine = '';

		if (book) {
			const lines = splitNovelLines(book.content, getNovelMaxCharsPerSegment(this.context));
			totalPages = Math.max(1, Math.ceil(lines.length / perPage));
			const progress = getProgressMap(this.context)[book.id] ?? 0;
			page = Math.min(totalPages - 1, Math.max(0, progress));
			const startLine = page * perPage;
			const novelSlice = lines.slice(startLine, startLine + perPage);
			const mixedRows = buildMixedRows(book.title, novelSlice, page, novelDensityPercent, fakeErrorLanguage);

			body = mixedRows
				.map((row) => {
					if (row.type === 'log') {
						return row.html;
					}
					return `<div class="${novelLineClass}">${escapeHtml(row.text)}</div>`;
				})
				.join('\n');

			metaLine = `当前小说：${escapeHtml(book.title)} ｜ 每页 ${perPage} 行 ｜ 字体：${fontSize}px ｜ 日志：${logFontSize}px ｜ 阅读进度：第 ${page + 1} / ${totalPages} 页`;
		} else {
			body =
				'<p class="empty-hint">暂无小说。请点击右上角「设置」导入 txt，或使用命令 <code>Quite Reader: Import TXT Books</code>。</p>';
			metaLine = `字体：${fontSize}px ｜ 日志：${logFontSize}px`;
		}

		const showReader = uiMode === 'reader' ? 'block' : 'none';
		const showSettings = uiMode === 'settings' ? 'block' : 'none';
		const hlChecked = highlight ? 'checked' : '';
		const langSel = (v: string) => (fakeErrorLanguage === v ? 'selected' : '');

		const novelColorHex = normalizeNovelTextColorHex(novelTextColorStored) ?? '';
		const novelColorCssBlock = novelColorHex
			? `.novel, .novel-hi, .novel-plain { color: ${novelColorHex} !important; }`
			: '';
		const fontPreviewColorStyle = novelColorHex ? `color: ${novelColorHex};` : '';
		const maxChars = Math.max(20, Math.min(500, Math.round(novelMaxCharsPerSegment)));
		const autoScrollChecked = autoScrollEnabled ? 'checked' : '';
		const autoScrollSpeed = Math.max(5, Math.min(300, Math.round(autoScrollSpeedPxPerSec)));

		const gotoSettingsBlock = book
			? `<p class="small">全书共 ${totalPages} 页，当前第 ${page + 1} 页。输入要跳转的页码（1～${totalPages}）。</p>
				<div class="settings-row" style="align-items:center; gap:10px; flex-wrap:wrap;">
					<input type="number" id="goto-page-input" min="1" max="${totalPages}" step="1" value="${page + 1}"
						style="width:4.5em; padding:4px 8px; background:var(--vscode-input-background); color:var(--vscode-input-foreground); border:1px solid var(--vscode-input-border); border-radius:4px;"
						onkeydown="if(event.key==='Enter'){ commitGotoPage(); }" />
					<button type="button" onclick="commitGotoPage()">跳转</button>
				</div>`
			: `<p class="small">请先导入并选择小说后再使用跳转。</p>`;

		return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		html, body { height: 100%; margin: 0; box-sizing: border-box; }
		body { display: flex; flex-direction: column; overflow: hidden; color: var(--vscode-editor-foreground); font-size: ${fontSize}px; line-height: 1.9; overflow-wrap: anywhere; word-break: break-word; }
		#scroll-root { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 10px 12px; -webkit-overflow-scrolling: touch; }
		.topbar { display: flex; justify-content: flex-end; align-items: center; margin-bottom: 10px; }
		button { border: 1px solid var(--vscode-button-border, transparent); background: var(--vscode-button-background); color: var(--vscode-button-foreground); padding: 4px 10px; cursor: pointer; }
		.btn-gear { min-width: 72px; }
		.meta { margin-bottom: 10px; opacity: 0.85; font-size: calc(${fontSize}px * 0.92); }
		.log-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin: 0.4em 0; font-family: var(--vscode-editor-font-family, monospace); font-size: ${logFontSize}px; line-height: 1.45; }
		.log-main { flex: 1; min-width: 0; }
		.log-ref { flex-shrink: 0; opacity: 0.72; font-size: 0.82em; color: var(--vscode-descriptionForeground); white-space: nowrap; max-width: 42%; overflow: hidden; text-overflow: ellipsis; text-align: right; }
		.log-node .log-main { color: var(--vscode-errorForeground, #f14c4c); }
		.log-exp .log-main { color: var(--vscode-editorWarning-foreground, #cca700); }
		.log-warn .log-main { color: var(--vscode-editorWarning-foreground, #cca700); }
		.log-info .log-main { color: var(--vscode-editor-foreground); }
		.log-info-tag { color: var(--vscode-textLink-foreground, #3794ff); font-weight: 600; }
		.log-info-ts { color: var(--vscode-symbolIcon-colorForeground, #75beff); }
		.log-err .log-main { color: var(--vscode-errorForeground, #f14c4c); }
		.novel { margin: 20px 0; line-height: 1.85; }
		.novel-hi { padding: 12px 14px; border-left: 3px solid var(--vscode-focusBorder); background: var(--vscode-editor-inactiveSelectionBackground); border-radius: 6px; }
		.novel-plain { padding: 0; border: none; background: transparent; border-radius: 0; }
		${novelColorCssBlock}
		.pager { margin-top: 18px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
		.small { opacity: 0.8; font-size: 12px; }
		.empty-hint { opacity: 0.9; }
		.empty-hint code { font-size: 0.9em; }
		.settings-panel { padding: 4px 0 8px; }
		.settings-title { margin: 0 0 12px; font-size: 1.05em; font-weight: 600; }
		.settings-group { margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.35)); }
		.settings-group:last-child { border-bottom: none; }
		.settings-label { display: block; margin-bottom: 8px; opacity: 0.9; font-size: calc(${fontSize}px * 0.9); }
		.settings-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
		.font-preview { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.45)); border-radius: 6px; background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); line-height: 1.75; }
		.log-font-preview { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.45)); border-radius: 6px; background: var(--vscode-editor-background); }
		.log-preview-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin: 0.35em 0; font-family: var(--vscode-editor-font-family, monospace); font-size: ${logFontSize}px; line-height: 1.45; }
		.hl-row { display: flex; align-items: center; gap: 8px; cursor: pointer; user-select: none; }
		.hl-row input { cursor: pointer; }
		.density-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 8px; }
		input[type="range"]#density-range { flex: 1; min-width: 140px; max-width: 320px; }
		#density-val { min-width: 3.2em; font-variant-numeric: tabular-nums; opacity: 0.95; }
		select#err-lang { max-width: 100%; padding: 4px 8px; background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border: 1px solid var(--vscode-dropdown-border); border-radius: 4px; }
	</style>
</head>
<body>
	<div id="scroll-root">
	<div id="top-anchor" aria-hidden="true"></div>
	<div class="topbar">
		<span class="btn-gear" style="display:${uiMode === 'reader' ? 'inline-block' : 'none'};cursor:pointer" onclick="post('openSettings')">⚙ 设置</span>
		<button class="btn-gear" style="display:${uiMode === 'settings' ? 'inline-block' : 'none'}" onclick="post('closeSettings')">← 返回阅读</button>
	</div>

	<div id="view-reader" style="display:${showReader}">
		<div class="meta">${metaLine}</div>
		${body}
		<div class="pager" style="display:${book ? 'flex' : 'none'}">
			<span style="cursor:pointer" onclick="post('prev')">上一页</span>
			<span style="cursor:pointer" onclick="post('next')">下一页</span>
			<span class="small">每页约 ${perPage} 行小说正文；密度、行数与报错风格在设置中调节。快捷键 Ctrl+Alt+, / .。</span>
		</div>
	</div>

	<div id="view-settings" style="display:${showSettings}">
		<div class="settings-panel">
			<div class="settings-title">设置</div>

			<div class="settings-group">
				<span class="settings-label">图书</span>
				<div class="settings-row">
					<button onclick="post('importBooks')">导入 txt</button>
					<button onclick="post('selectBook')">切换小说</button>
					<button onclick="post('deleteBook')">删除小说</button>
				</div>
			</div>

			<div class="settings-group">
				<span class="settings-label">跳转页码</span>
				${gotoSettingsBlock}
			</div>

			<div class="settings-group">
				<span class="settings-label">小说字体（${fontSize}px）</span>
				<p class="small">正文颜色：${novelColorHex ? `自定义 ${novelColorHex}` : '跟随编辑器主题色'}</p>
				<div class="settings-row" style="align-items:center; gap:10px; flex-wrap:wrap;">
					<label class="small" style="display:flex; align-items:center; gap:6px; cursor:pointer;">
						<span>颜色</span>
						<input type="color" id="novel-color-picker" value="${novelColorHex || '#cccccc'}"
							style="width:36px; height:24px; padding:0; border:1px solid var(--vscode-input-border); cursor:pointer;"
							onchange="postNovelColor(this.value)" />
					</label>
					<button type="button" onclick="postNovelColor('')">跟随主题</button>
				</div>
				<div class="settings-row">
					<button onclick="post('fontMinus')">A−</button>
					<button onclick="post('fontPlus')">A+</button>
				</div>
				<div class="font-preview" style="font-size: ${fontSize}px; ${fontPreviewColorStyle}">
					预览：当前小说字体为 ${fontSize}px。这是一段用于预览阅读效果的示例文字，调整 A− / A+ 时此处会同步变化。
				</div>
			</div>

			<div class="settings-group">
				<span class="settings-label">日志/报错字体（${logFontSize}px，独立于小说）</span>
				<div class="settings-row">
					<button onclick="post('logFontMinus')">小</button>
					<button onclick="post('logFontPlus')">大</button>
				</div>
				<div class="log-font-preview">
					<div class="log-preview-row log-node">
						<span class="log-main">(node:4336) [DEP0040] DeprecationWarning: The 'punycode' module is deprecated.</span>
						<span class="log-ref">...tensionHostProcess.js:62</span>
					</div>
					<div class="log-preview-row log-info">
						<span class="log-main"><span class="log-info-tag">[INFO]</span> <span class="log-info-ts">2026-03-24T10:21:53.262Z</span> - Translations initialized.</span>
						<span class="log-ref">telemetry.ts:41</span>
					</div>
				</div>
				<p class="small" style="margin:8px 0 0">仅影响上方仿调试控制台日志行，不随小说字体变化。</p>
			</div>

			<div class="settings-group">
				<span class="settings-label">小说密度（<span id="density-val">${novelDensityPercent}%</span>）</span>
				<p class="small">滑块越高：小说行相对越多、穿插的报错/日志行越少；越低：报错信息越多、正文越稀疏。</p>
				<div class="density-row">
					<span class="small">低</span>
					<input type="range" id="density-range" min="0" max="100" value="${novelDensityPercent}"
						oninput="var el=document.getElementById('density-val'); if(el) el.textContent=this.value+'%';"
						onchange="postDensity(Number(this.value))" />
					<span class="small">高</span>
				</div>
			</div>

			<div class="settings-group">
				<span class="settings-label">每页小说行数</span>
				<p class="small">仅统计正文行数（不含穿插的报错行）。数值越大，单页越长、总页数越少；范围 1～50。</p>
				<div class="settings-row" style="align-items:center; gap:10px;">
					<input type="number" id="lines-input" min="1" max="50" step="1" value="${novelLinesPerPage}"
						style="width:4.5em; padding:4px 8px; background:var(--vscode-input-background); color:var(--vscode-input-foreground); border:1px solid var(--vscode-input-border); border-radius:4px;"
						onchange="commitLinesPerPage(this)"
						onkeydown="if(event.key==='Enter'){ commitLinesPerPage(this); }" />
					<span class="small">行（1～50）</span>
				</div>
			</div>

			<div class="settings-group">
				<span class="settings-label">每页单段最多字数</span>
				<p class="small">当原始 txt 某一行过长时会自动分段。该值控制每段最大字数（默认 100），范围 20～500。</p>
				<div class="settings-row" style="align-items:center; gap:10px;">
					<input type="number" id="max-chars-input" min="20" max="500" step="1" value="${maxChars}"
						style="width:5.5em; padding:4px 8px; background:var(--vscode-input-background); color:var(--vscode-input-foreground); border:1px solid var(--vscode-input-border); border-radius:4px;"
						onchange="commitMaxCharsPerSeg(this)"
						onkeydown="if(event.key==='Enter'){ commitMaxCharsPerSeg(this); }" />
					<span class="small">字（20～500）</span>
				</div>
			</div>

			<div class="settings-group">
				<span class="settings-label">报错信息风格</span>
				<p class="small">选择仿哪种语言的编译器 / 运行时报错样式（仅影响穿插行，不改变小说正文）。</p>
				<select id="err-lang" onchange="postFakeLang(this.value)">
					<option value="debug" ${langSel('debug')}>Node / 调试控制台（默认）</option>
					<option value="python" ${langSel('python')}>Python</option>
					<option value="java" ${langSel('java')}>Java</option>
					<option value="cpp" ${langSel('cpp')}>C++</option>
					<option value="javascript" ${langSel('javascript')}>JavaScript</option>
				</select>
			</div>

			<div class="settings-group">
				<span class="settings-label">显示</span>
				<label class="hl-row">
					<input type="checkbox" id="hl-bg" ${hlChecked} onchange="postHighlight(this.checked)" />
					<span>小说行高亮背景</span>
				</label>
				<p class="small" style="margin:8px 0 0">关闭后正文行不再使用背景色与左侧竖线，仅保留普通文本样式。</p>
			</div>

			<div class="settings-group">
				<span class="settings-label">自动滚动</span>
				<label class="hl-row">
					<input type="checkbox" id="auto-scroll" ${autoScrollChecked} onchange="postAutoScrollEnabled(this.checked)" />
					<span>开启自动向下滚动</span>
				</label>
				<p class="small" style="margin:8px 0 0">开启后阅读页会自动向下滚动（到页底停止）。</p>
				<div class="settings-row" style="align-items:center; gap:10px; margin-top:10px;">
					<span class="small">速度</span>
					<input type="number" id="auto-scroll-speed" min="5" max="300" step="1" value="${autoScrollSpeed}"
						style="width:6em; padding:4px 8px; background:var(--vscode-input-background); color:var(--vscode-input-foreground); border:1px solid var(--vscode-input-border); border-radius:4px;"
						onchange="commitAutoScrollSpeed(this)"
						onkeydown="if(event.key==='Enter'){ commitAutoScrollSpeed(this); }" />
					<span class="small">px/s（5～300）</span>
				</div>
			</div>
		</div>
	</div>
	</div>

	<script>
		const vscode = acquireVsCodeApi();
		const __isSettingsMode = ${uiMode === 'settings' ? 'true' : 'false'};

		function rememberSettingsScroll() {
			if (!__isSettingsMode) {
				return;
			}
			const root = document.getElementById('scroll-root');
			if (!root) {
				return;
			}
			const prev = vscode.getState() || {};
			vscode.setState(Object.assign({}, prev, { settingsScrollTop: root.scrollTop }));
		}

		(function restoreSettingsScroll() {
			if (!__isSettingsMode) {
				return;
			}
			const root = document.getElementById('scroll-root');
			if (!root) {
				return;
			}
			const st = vscode.getState() || {};
			const top = st && typeof st.settingsScrollTop === 'number' ? st.settingsScrollTop : null;
			if (top !== null && Number.isFinite(top)) {
				root.scrollTop = top;
			}
		})();
		function post(type) {
			rememberSettingsScroll();
			vscode.postMessage({ type: type });
		}
		function postHighlight(enabled) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setHighlight', enabled: enabled });
		}
		function postDensity(value) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setNovelDensity', value: value });
		}
		function postFakeLang(value) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setFakeErrorLanguage', value: value });
		}
		function postLinesPerPage(value) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setNovelLinesPerPage', value: value });
		}
		function postAutoScrollEnabled(enabled) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setAutoScrollEnabled', enabled: enabled });
		}
		function commitLinesPerPage(el) {
			rememberSettingsScroll();
			var v = parseInt(el.value, 10);
			if (!Number.isFinite(v)) {
				v = 6;
			}
			v = Math.max(1, Math.min(50, v));
			el.value = v;
			postLinesPerPage(v);
		}
		function commitMaxCharsPerSeg(el) {
			rememberSettingsScroll();
			var v = parseInt(el.value, 10);
			if (!Number.isFinite(v)) {
				v = 100;
			}
			v = Math.max(20, Math.min(500, v));
			el.value = v;
			vscode.postMessage({ type: 'setNovelMaxCharsPerSegment', value: v });
		}
		function commitAutoScrollSpeed(el) {
			rememberSettingsScroll();
			var v = parseInt(el.value, 10);
			if (!Number.isFinite(v)) {
				v = 30;
			}
			v = Math.max(5, Math.min(300, v));
			el.value = v;
			vscode.postMessage({ type: 'setAutoScrollSpeed', value: v });
		}
		function commitGotoPage() {
			rememberSettingsScroll();
			var el = document.getElementById('goto-page-input');
			if (!el) {
				return;
			}
			var v = parseInt(el.value, 10);
			if (!Number.isFinite(v)) {
				return;
			}
			vscode.postMessage({ type: 'gotoPage', page: v });
		}
		function postNovelColor(value) {
			rememberSettingsScroll();
			vscode.postMessage({ type: 'setNovelTextColor', value: value });
		}
		/** 程序化滚动会触发 scroll；翻页/scrollToTop 时用时间窗忽略，自动下滑 tick 时用 expected 对齐判断 */
		let ignoreScrollPauseUntil = 0;
		let expectedAutoScrollTop = null;
		function bumpIgnoreScrollPause(ms) {
			ignoreScrollPauseUntil = Math.max(ignoreScrollPauseUntil, Date.now() + ms);
		}
		function scrollToTop() {
			bumpIgnoreScrollPause(500);
			expectedAutoScrollTop = 0;
			const root = document.getElementById('scroll-root');
			if (root) {
				root.scrollTop = 0;
			}
			const top = document.getElementById('top-anchor');
			if (top) {
				top.scrollIntoView({ block: 'start' });
			}
			window.scrollTo(0, 0);
			const sc = document.scrollingElement;
			if (sc) {
				sc.scrollTop = 0;
			}
		}
		document.addEventListener('keydown', function(e) {
			if (!e.ctrlKey || !e.altKey) {
				return;
			}
			if (e.code === 'Comma' || e.key === ',') {
				e.preventDefault();
				e.stopPropagation();
				post('prev');
			} else if (e.code === 'Period' || e.key === '.') {
				e.preventDefault();
				e.stopPropagation();
				post('next');
			}
		}, true);

		(function autoScrollLoop() {
			const enabled = ${autoScrollEnabled ? 'true' : 'false'};
			const speed = ${autoScrollSpeed}; // px/s
			const isReader = ${uiMode === 'reader' ? 'true' : 'false'};
			const IDLE_MS = 3000;
			if (!enabled || !isReader) {
				return;
			}
			const root = document.getElementById('scroll-root');
			if (!root) {
				return;
			}

			let pausedUntil = 0;
			let rafId = 0;
			let hovering = false;

			function nowMs() {
				return Date.now();
			}

			function stop() {
				if (rafId) {
					cancelAnimationFrame(rafId);
					rafId = 0;
				}
			}

			function pauseForUserInteraction() {
				pausedUntil = Math.max(pausedUntil, nowMs() + IDLE_MS);
				stop();
				// 空闲一段时间后尝试恢复
				setTimeout(tryResume, IDLE_MS + 20);
			}

			function tryResume() {
				if (rafId) {
					return;
				}
				if (!hovering) {
					return;
				}
				if (nowMs() < pausedUntil) {
					return;
				}
				start();
			}

			// 仅在鼠标 hover 在阅读区域时滚动；离开立即停止
			root.addEventListener('mouseenter', function() {
				hovering = true;
				tryResume();
			}, { passive: true });
			root.addEventListener('mouseleave', function() {
				hovering = false;
				stop();
			}, { passive: true });
			hovering = root.matches(':hover');

			// 用户操作：滚轮、触摸滑动、键盘翻动（仅鼠标移动不暂停）
			root.addEventListener('wheel', pauseForUserInteraction, { passive: true });
			root.addEventListener('touchstart', pauseForUserInteraction, { passive: true });
			root.addEventListener('touchmove', pauseForUserInteraction, { passive: true });
			// 拖拽滚动条时通常只有 scroll，无 wheel：与自动下滑 tick 的 scrollTop 比对，避免误暂停
			root.addEventListener('scroll', function() {
				if (nowMs() < ignoreScrollPauseUntil) {
					return;
				}
				if (
					expectedAutoScrollTop !== null &&
					Math.abs(root.scrollTop - expectedAutoScrollTop) < 2
				) {
					return;
				}
				pauseForUserInteraction();
			}, { passive: true });
			document.addEventListener('keydown', function(e) {
				// 方向键/翻页键/空格等都认为是“用户在阅读操作”
				if (
					e.key === 'ArrowUp' ||
					e.key === 'ArrowDown' ||
					e.key === 'PageUp' ||
					e.key === 'PageDown' ||
					e.key === 'Home' ||
					e.key === 'End' ||
					e.key === ' ' ||
					e.key === 'Spacebar'
				) {
					pauseForUserInteraction();
				}
			}, true);

			let last = performance.now();
			function tick(ts) {
				const t = nowMs();
				if (!hovering) {
					rafId = 0;
					return;
				}
				if (t < pausedUntil) {
					rafId = 0;
					setTimeout(tryResume, Math.max(80, pausedUntil - t));
					return;
				}

				const dt = Math.max(0, (ts - last) / 1000);
				last = ts;
				const maxScroll = root.scrollHeight - root.clientHeight;
				if (maxScroll <= 0) {
					rafId = 0;
					return;
				}
				const next = Math.min(maxScroll, root.scrollTop + speed * dt);
				expectedAutoScrollTop = next;
				root.scrollTop = next;
				if (next >= maxScroll - 1) {
					rafId = 0;
					return;
				}
				rafId = requestAnimationFrame(tick);
			}

			function start() {
				last = performance.now();
				rafId = requestAnimationFrame(tick);
			}

			// 先滚到顶，再启动自动下滑，避免与 scrollToTop 的多次定时器打架
			scrollToTop();
			[0, 16, 48, 120].forEach(function(ms) {
				setTimeout(scrollToTop, ms);
			});
			setTimeout(function() {
				// 只有 hover 在阅读区域时才开始滚动
				if (hovering) {
					start();
				}
			}, 160);
		})();
	</script>
</body>
</html>`;
	}
}

type Row = { type: 'log'; html: string } | { type: 'novel'; text: string };

/** 密度 0～100：越高穿插的报错行越少（小说占比越高） */
function logsPerNovelLine(densityPercent: number, lineIndex: number): number {
	const maxLogs = 8;
	const base = Math.round(((100 - densityPercent) / 100) * maxLogs);
	const jitter = lineIndex % 2;
	return Math.max(0, Math.min(maxLogs, base + jitter));
}

function buildMixedRows(
	title: string,
	novelLines: string[],
	page: number,
	densityPercent: number,
	language: FakeErrorLanguage
): Row[] {
	const rows: Row[] = [];
	const seed = page * 9973;

	for (let i = 0; i < novelLines.length; i++) {
		const logCount = logsPerNovelLine(densityPercent, i);
		for (let q = 0; q < logCount; q++) {
			const s = seed + i * 131 + q * 17;
			rows.push({ type: 'log', html: buildFakeErrorRow(s, title, language) });
		}
		rows.push({ type: 'novel', text: novelLines[i] });
	}

	// 每页尾部补一些日志，模拟控制台“收尾输出”
	const tailBase = Math.round(((100 - densityPercent) / 100) * 4); // 0~4
	const tailCount = Math.max(1, Math.min(6, tailBase + (novelLines.length % 2))); // 1~6
	for (let t = 0; t < tailCount; t++) {
		const s = seed + 900_000 + t * 97;
		rows.push({ type: 'log', html: buildFakeErrorRow(s, title, language) });
	}

	return rows;
}

function pickFakeRefDebug(seed: number): string {
	const files = [
		'extensionHostProcess.js',
		'mainThreadExtensionService.ts',
		'extHostTelemetry.js',
		'async_hooks.js',
		'node:internal/modules/cjs/loader',
		'vscode-file://vscode-app/out/vs/workbench/api/node/extensionHostProcess.js',
		'telemetryAppender.ts',
		'vscode-file://vscode-app/out/vs/base/common/async.ts'
	];
	const line = 12 + (seed % 220);
	const f = files[seed % files.length];
	const tail = f.length > 28 ? `...${f.slice(-26)}` : f;
	return `${tail}:${line}`;
}

function pickFakeRef(seed: number, lang: FakeErrorLanguage): string {
	const line = 1 + (seed % 220);
	const col = 1 + (seed % 60);
	switch (lang) {
		case 'python': {
			const files = ['app.py', 'src/main.py', 'tests/test_app.py', 'venv/lib/python3.11/site-packages/pkg/__init__.py'];
			return `${files[seed % files.length]}:${line}`;
		}
		case 'java': {
			const files = ['src/main/java/com/example/App.java', 'Main.java', 'module-info.java', 'build.gradle'];
			return `${files[seed % files.length]}:${line}`;
		}
		case 'cpp': {
			const files = ['main.cpp', 'src/foo.cpp', 'include/bar.h', 'CMakeLists.txt'];
			return `${files[seed % files.length]}:${line}:${col}`;
		}
		case 'javascript': {
			const files = ['index.js', 'src/App.tsx', 'node_modules/lodash/lodash.js', 'eslint.config.js'];
			return `${files[seed % files.length]}:${line}:${col}`;
		}
		default:
			return pickFakeRefDebug(seed);
	}
}

function fakeIsoTimestamp(seed: number): string {
	const sec = 48 + (seed % 12);
	const ms = 100 + ((seed * 7919) % 899);
	return `2026-03-24T10:21:${String(sec).padStart(2, '0')}.${ms}Z`;
}

function buildFakeErrorRow(seed: number, bookTitle: string, lang: FakeErrorLanguage): string {
	switch (lang) {
		case 'python':
			return buildPythonErrorRow(seed, bookTitle);
		case 'java':
			return buildJavaErrorRow(seed, bookTitle);
		case 'cpp':
			return buildCppErrorRow(seed, bookTitle);
		case 'javascript':
			return buildJavaScriptErrorRow(seed, bookTitle);
		case 'debug':
		default:
			return buildDebugConsoleRow(seed, bookTitle);
	}
}

function buildDebugConsoleRow(seed: number, bookTitle: string): string {
	const pid = 3200 + (seed % 9000);
	const ts = fakeIsoTimestamp(seed);
	const ref = pickFakeRef(seed + 3, 'debug');

	const kind = seed % 11;
	let cls = 'log-row log-info';
	let mainInner = '';

	if (kind === 0 || kind === 1) {
		cls = 'log-row log-node';
		const lines = [
			`(node:${pid}) [DEP0040] DeprecationWarning: The 'punycode' module is deprecated. Please use a userland alternative instead.`,
			`(node:${pid}) [DEP0180] DeprecationWarning: fs.Stats constructor is deprecated.`,
			`(node:${pid}) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///C:/Users/dev/AppData/Local/Programs/cursor/resources/app/out/vs/loader.js is not specified and it doesn't parse as CommonJS.`,
			`(node:${pid}) Warning: To load an ES module, set "type": "module" in the package.json or use the .mjs extension.`
		];
		mainInner = escapeHtml(lines[seed % lines.length]);
	} else if (kind === 2) {
		cls = 'log-row log-exp';
		const lines = [
			`(node:${pid}) ExperimentalWarning: SQLite is an experimental feature and might change at any time`,
			`(node:${pid}) ExperimentalWarning: Importing JSON modules is an experimental feature and might change at any time`
		];
		mainInner = escapeHtml(lines[seed % lines.length]);
	} else if (kind === 3 || kind === 4) {
		cls = 'log-row log-warn';
		const lines = [
			`[Extension Host] debugger listening on port ${9222 + (seed % 80)}`,
			`[Extension Host] Potential listener leak detected. 11 listeners added to 'onDidChangeConfiguration'. Use emitter.setMaxListeners() to increase limit`,
			`(node:${pid}) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 exit listeners added to [process].`
		];
		mainInner = escapeHtml(lines[seed % lines.length]);
	} else if (kind === 5 || kind === 6) {
		cls = 'log-row log-info';
		const msgs = [
			`Translations initialized.`,
			`Extension activated!`,
			`Resolving activation events for extension host...`,
			`Registered ${12 + (seed % 40)} extension points.`,
			`Workspace folder: ${bookTitle.replace(/\.[^.]+$/, '')}`,
			`Telemetry level: ${seed % 2 === 0 ? 'off' : 'error'}`
		];
		const msg = escapeHtml(msgs[seed % msgs.length]);
		mainInner = `<span class="log-info-tag">[INFO]</span> <span class="log-info-ts">${escapeHtml(ts)}</span> - ${msg}`;
	} else {
		cls = 'log-row log-err';
		const lines = [
			`ApplicationInsights:Sender (2) ['Ingestion endpoint could not be reached. (status: 0)']`,
			`rejected promise not handled within 1 second: Error: Failed to get copilot token. reason: RequestFailed`,
			`Error: ENOENT: no such file or directory, open 'C:\\\\Users\\\\dev\\\\AppData\\\\Local\\\\Temp\\\\vscode-${pid}.sock'`,
			`Extension host terminated unexpectedly. Code: ${100 + (seed % 50)}`,
			`Network request failed: getaddrinfo ENOTFOUND marketplace.visualstudio.com`,
			`[uncaught exception in main] TypeError: Cannot read properties of undefined (reading 'id')`
		];
		mainInner = escapeHtml(lines[seed % lines.length]);
	}

	return `<div class="${cls}"><span class="log-main">${mainInner}</span><span class="log-ref">${escapeHtml(ref)}</span></div>`;
}

function buildPythonErrorRow(seed: number, _bookTitle: string): string {
	const ref = pickFakeRef(seed, 'python');
	const ln = 1 + (seed % 120);
	const k = seed % 9;
	const cls =
		k === 2 || k === 5 ? 'log-row log-warn' : k === 7 ? 'log-row log-info' : 'log-row log-err';
	const lines = [
		`Traceback (most recent call last):`,
		`  File "app.py", line ${ln}, in <module>`,
		`IndentationError: unexpected indent`,
		`ModuleNotFoundError: No module named 'numpy'`,
		`SyntaxError: invalid syntax`,
		`TypeError: unsupported operand type(s) for +: 'int' and 'str'`,
		`  File "src/main.py", line ${ln}, in run`,
		`NameError: name 'foo' is not defined`,
		`UnicodeDecodeError: 'utf-8' codec can't decode byte 0xff in position ${seed % 40}: invalid start byte`
	];
	const mainInner = escapeHtml(lines[k % lines.length]);
	return `<div class="${cls}"><span class="log-main">${mainInner}</span><span class="log-ref">${escapeHtml(ref)}</span></div>`;
}

function buildJavaErrorRow(seed: number, _bookTitle: string): string {
	const ref = pickFakeRef(seed, 'java');
	const ln = 1 + (seed % 200);
	const k = seed % 8;
	const cls = k === 4 || k === 5 ? 'log-row log-warn' : 'log-row log-err';
	const lines = [
		`Main.java:${ln}: error: cannot find symbol`,
		`  symbol:   method bar()`,
		`  location: class com.example.App`,
		`error: incompatible types: int cannot be converted to java.lang.String`,
		`Exception in thread "main" java.lang.NullPointerException: Cannot invoke "Object.toString()" because "x" is null`,
		`warning: [unchecked] unchecked conversion`,
		`error: package org.junit does not exist`,
		`BUILD FAILED in 3s`
	];
	const mainInner = escapeHtml(lines[k % lines.length]);
	return `<div class="${cls}"><span class="log-main">${mainInner}</span><span class="log-ref">${escapeHtml(ref)}</span></div>`;
}

function buildCppErrorRow(seed: number, _bookTitle: string): string {
	const ref = pickFakeRef(seed, 'cpp');
	const ln = 1 + (seed % 180);
	const col = 1 + (seed % 40);
	const k = seed % 8;
	const cls = k === 3 || k === 6 ? 'log-row log-warn' : 'log-row log-err';
	const lines = [
		`main.cpp:${ln}:${col}: error: 'cout' was not declared in this scope`,
		`main.cpp:${ln}:${col}: warning: unused variable 'x' [-Wunused-variable]`,
		`error: expected ';' before '}' token`,
		`collect2: error: ld returned 1 exit status`,
		`fatal error: 'vector' file not found`,
		`main.cpp:${ln}:${col}: error: no matching function for call to 'std::max'`,
		`warning: comparison of integer expressions of different signedness: 'int' and 'size_t'`,
		`undefined reference to \`vtable for Foo\``
	];
	const mainInner = escapeHtml(lines[k % lines.length]);
	return `<div class="${cls}"><span class="log-main">${mainInner}</span><span class="log-ref">${escapeHtml(ref)}</span></div>`;
}

function buildJavaScriptErrorRow(seed: number, _bookTitle: string): string {
	const ref = pickFakeRef(seed, 'javascript');
	const k = seed % 9;
	const cls =
		k === 2 || k === 5 ? 'log-row log-warn' : k === 7 ? 'log-row log-info' : 'log-row log-err';
	const lines = [
		`ReferenceError: foo is not defined`,
		`SyntaxError: Unexpected token '}'`,
		`TypeError: Cannot read properties of undefined (reading 'map')`,
		`eslint: error  'x' is assigned a value but never used  no-unused-vars`,
		`Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'lodash' imported from index.js`,
		`DeprecationWarning: Buffer() is deprecated due to security and usability issues`,
		`TS2322: Type 'string' is not assignable to type 'number'.`,
		`npm ERR! code ELIFECYCLE`,
		`UnhandledPromiseRejectionWarning: Error: connect ECONNREFUSED 127.0.0.1:3000`
	];
	const mainInner = escapeHtml(lines[k % lines.length]);
	return `<div class="${cls}"><span class="log-main">${mainInner}</span><span class="log-ref">${escapeHtml(ref)}</span></div>`;
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#039;');
}

