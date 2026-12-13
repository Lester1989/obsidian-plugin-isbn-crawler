import { App, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile } from 'obsidian';
import { DefaultHttpClient } from './http/httpClient';
import { fetchBookByIsbn } from './services/bookService';
import { downloadCoverToVault } from './services/coverDownloader';
import {
  applyBookTemplate,
  buildBookPlaceholderMap,
  getAvailablePlaceholders,
  renderTemplateString,
  stripIsbnCrawlerCodeBlocks,
} from './services/templateRenderer';
import { DEFAULT_SETTINGS, type IsbnCrawlerSettings } from './types';
import { ensureValidIsbn } from './utils/isbn';
import { OpenLibrarySource } from './sources/openLibrarySource';
import { GoogleBooksSource } from './sources/googleBooksSource';
import { DnbSource } from './sources/dnbSource';
import type { BookRecord } from './types';
import type { BookSource } from './sources/sourceTypes';

class IsbnInputModal extends Modal {
  private isbnInput = '';
  private readonly onSubmit: (isbn: string) => void;

  constructor(app: IsbnCrawler['app'], onSubmit: (isbn: string) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h3', { text: 'Isbn eingeben' });

    new Setting(contentEl)
      .setName('Isbn')
      .setDesc('Isbn-10 oder isbn-13, mit oder ohne bindestriche.')
      .addText((text) => {
        text.setPlaceholder('978-3-551-55167-2').onChange((value) => {
          this.isbnInput = value;
        });
        text.inputEl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            this.submit();
          }
        });
        window.setTimeout(() => text.inputEl.focus(), 0);
      });

    new Setting(contentEl).addButton((button) => {
      button.setButtonText('Abfragen').setCta().onClick(() => this.submit());
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private submit(): void {
    this.close();
    this.onSubmit(this.isbnInput);
  }
}

function askForIsbn(plugin: IsbnCrawler): Promise<string> {
  return new Promise((resolve) => {
    new IsbnInputModal(plugin.app, (isbn) => resolve(isbn)).open();
  });
}

function sanitizeFileName(baseName: string): string {
  const withoutControls = Array.from(baseName)
    .filter((char) => char.charCodeAt(0) >= 32)
    .join('');

  return withoutControls
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '')
    .trim();
}

function stripMarkdownExtension(name: string): string {
  return name.replace(/\.md$/i, '').trim();
}

function getUniqueMarkdownPath(
  plugin: IsbnCrawler,
  folderPath: string | null | undefined,
  baseName: string
): string {
  const cleanBaseName = sanitizeFileName(stripMarkdownExtension(baseName)) || 'buch-ohne-name';
  const prefix = folderPath && folderPath !== '/' ? `${folderPath}/` : '';

  let candidate = `${prefix}${cleanBaseName}.md`;
  let index = 1;
  while (plugin.app.vault.getAbstractFileByPath(candidate)) {
    candidate = `${prefix}${cleanBaseName}-${index}.md`;
    index += 1;
  }
  return candidate;
}

function buildExampleTemplateNote(): string {
  const placeholders = getAvailablePlaceholders();
  const placeholderList = placeholders.map((name) => `- {{${name}}}`).join('\n');

  return [
    '# Buchvorlage (ISBN Crawler)',
    '',
    '```isbn-crawler',
    '```',
    '',
    '## Beispiel-Layout',
    '',
    '# {{titel}}',
    '',
    'Autor: {{autor}}',
    'Verlag: {{verlag}}',
    'ISBN: {{isbn}}',
    'Cover: {{cover_embed}}',
    '',
    '## Klappentext',
    '{{klappentext}}',
    '',
    '## Alle verfuegbaren Platzhalter',
    placeholderList,
    '',
  ].join('\n');
}

class IsbnCrawlerSettingTab extends PluginSettingTab {
  private readonly plugin: IsbnCrawler;

  constructor(app: App, plugin: IsbnCrawler) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions(): unknown[] {
    return [
      {
        id: 'googleApiKey',
        name: 'Google books API key',
        desc: 'Optional. Used for enriched Google books metadata.',
      },
      {
        id: 'outputFileNameTemplate',
        name: 'Dateiname template',
        desc: 'Platzhalter fuer neue dateinamen, z. B. {{titel}} - {{isbn}}.',
      },
      {
        id: 'downloadCoverImage',
        name: 'Cover download aktivieren',
        desc: 'Wenn aktiv, wird das cover lokal gespeichert und in platzhalter eingebettet.',
      },
      {
        id: 'coverStorageFolder',
        name: 'Cover speicherordner',
        desc: 'Optionaler vault-pfad. Leer = gleicher ordner wie die erzeugte notiz.',
      },
      {
        id: 'enableOpenLibrarySource',
        name: 'Openlibrary quelle aktivieren',
        desc: 'Aktiviert Openlibrary als datenquelle.',
      },
      {
        id: 'enableGoogleBooksSource',
        name: 'Google books quelle aktivieren',
        desc: 'Aktiviert Google books als datenquelle.',
      },
      {
        id: 'enableDnbSource',
        name: 'Dnb quelle aktivieren',
        desc: 'Aktiviert Dnb als datenquelle.',
      },
    ];
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName('Google books API key')
      .setDesc('Optional. Used for enriched Google books metadata.')
      .addText((text) => {
        text
          .setPlaceholder('Aiza...')
          .setValue(this.plugin.settings.googleApiKey)
          .onChange(async (value) => {
            this.plugin.settings.googleApiKey = value.trim();
            await this.plugin.saveSettings();
          });
        text.inputEl.type = 'password';
      });

    new Setting(containerEl)
      .setName('Dateiname template')
      .setDesc('Platzhalter fuer neue dateinamen, z. B. {{titel}} - {{isbn}}.')
      .addText((text) => {
        text
          .setPlaceholder('{{titel}} - {{isbn}}')
          .setValue(this.plugin.settings.outputFileNameTemplate)
          .onChange(async (value) => {
            this.plugin.settings.outputFileNameTemplate = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName('Cover download aktivieren')
      .setDesc('Speichert cover lokal und setzt lokale bild-platzhalter.')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.downloadCoverImage).onChange(async (value) => {
          this.plugin.settings.downloadCoverImage = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Cover speicherordner')
      .setDesc('Optionaler vault-ordner, zum beispiel assets/covers. Leer = ausgabeordner der notiz.')
      .addText((text) => {
        text
          .setPlaceholder('Assets/covers')
          .setValue(this.plugin.settings.coverStorageFolder)
          .onChange(async (value) => {
            this.plugin.settings.coverStorageFolder = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName('Openlibrary quelle aktivieren')
      .setDesc('Aktiviert openlibrary als datenquelle.')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.enableOpenLibrarySource).onChange(async (value) => {
          this.plugin.settings.enableOpenLibrarySource = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Google books quelle aktivieren')
      .setDesc('Aktiviert Google books als datenquelle.')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.enableGoogleBooksSource).onChange(async (value) => {
          this.plugin.settings.enableGoogleBooksSource = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('Dnb quelle aktivieren')
      .setDesc('Aktiviert dnb als datenquelle.')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.enableDnbSource).onChange(async (value) => {
          this.plugin.settings.enableDnbSource = value;
          await this.plugin.saveSettings();
        });
      });
  }
}

export default class IsbnCrawler extends Plugin {
  settings: IsbnCrawlerSettings = DEFAULT_SETTINGS;
  private readonly http = new DefaultHttpClient();

  private getEnabledSources(): BookSource[] {
    const sources: BookSource[] = [];

    if (this.settings.enableOpenLibrarySource) {
      sources.push(new OpenLibrarySource());
    }
    if (this.settings.enableGoogleBooksSource) {
      sources.push(new GoogleBooksSource());
    }
    if (this.settings.enableDnbSource) {
      sources.push(new DnbSource());
    }

    return sources;
  }

  private ensureAtLeastOneSourceEnabled(): void {
    if (this.getEnabledSources().length === 0) {
      throw new Error('Mindestens eine externe quelle muss aktiviert sein.');
    }
  }

  private renderOutputFileName(record: BookRecord, templatePath: string): string {
    const placeholders = buildBookPlaceholderMap(record, templatePath, null);
    const rawTemplate = this.settings.outputFileNameTemplate || '{{titel}} - {{isbn}}';
    const rendered = renderTemplateString(rawTemplate, placeholders).trim();
    const fallback = `buch-${record.isbn}`;
    return rendered || fallback;
  }

  private async createBookPageFromTemplate(rawIsbn: string, templatePath: string): Promise<TFile> {
    this.ensureAtLeastOneSourceEnabled();

    const normalized = ensureValidIsbn(rawIsbn);

    const templateAbstractFile = this.app.vault.getAbstractFileByPath(templatePath);
    if (!(templateAbstractFile instanceof TFile)) {
      throw new Error('Template-datei konnte nicht gefunden werden.');
    }

    const rawTemplate = await this.app.vault.cachedRead(templateAbstractFile);
    const template = stripIsbnCrawlerCodeBlocks(rawTemplate);
    if (!template.trim()) {
      throw new Error('Template ist leer. Bitte inhalt und platzhalter in die seite schreiben.');
    }

    const enabledSources = this.getEnabledSources();
    const record = await fetchBookByIsbn(
      normalized,
      {
        http: this.http,
        googleApiKey: this.settings.googleApiKey || undefined,
      },
      {
        googleApiKey: this.settings.googleApiKey || undefined,
        angefragtAm: new Date().toISOString().slice(0, 10),
      },
      enabledSources
    );

    const outputBaseName = this.renderOutputFileName(record, templateAbstractFile.path);
    const outputPath = getUniqueMarkdownPath(this, templateAbstractFile.parent?.path, outputBaseName);
    let coverLocalPath: string | null = null;

    if (this.settings.downloadCoverImage && record.coverUrl) {
      const coverResult = await downloadCoverToVault(
        this,
        this.http,
        record.coverUrl,
        outputPath,
        normalized,
        this.settings.coverStorageFolder
      );
      coverLocalPath = coverResult.filePath;
    }

    const rendered = applyBookTemplate(template, record, templateAbstractFile.path, coverLocalPath);
    return await this.app.vault.create(outputPath, rendered);
  }

  private async createExampleTemplatePage(): Promise<void> {
    const activeFile = this.app.workspace.getActiveFile();
    const folderPath = activeFile?.parent?.path;
    const examplePath = getUniqueMarkdownPath(this, folderPath, 'isbn-template-beispiel');
    const exampleContent = buildExampleTemplateNote();
    const file = await this.app.vault.create(examplePath, exampleContent);
    await this.app.workspace.getLeaf(true).openFile(file);
    new Notice(`Beispiel-template erstellt: ${file.path}`);
  }

  private renderTemplateWidget(containerEl: HTMLElement, sourcePath: string): void {
    containerEl.empty();

    const wrapper = containerEl.createDiv({ cls: 'isbn-crawler-widget' });
    wrapper.createEl('strong', { text: 'Isbn crawler' });

    const input = wrapper.createEl('input', {
      type: 'text',
      placeholder: '978-3-551-55167-2',
    });
    input.addClass('isbn-crawler-widget-input');

    const button = wrapper.createEl('button', { text: 'Buchseite erstellen' });

    const execute = async (): Promise<void> => {
      const isbn = input.value.trim();
      if (!isbn) {
        new Notice('Bitte eine isbn eingeben.');
        return;
      }

      button.disabled = true;
      new Notice('Isbn wird abgefragt...');
      try {
        const file = await this.createBookPageFromTemplate(isbn, sourcePath);
        await this.app.workspace.getLeaf(true).openFile(file);
        new Notice(`Buchseite gespeichert: ${file.path}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
        new Notice(`Isbn-abfrage fehlgeschlagen: ${message}`);
        console.error('isbn-crawler error', error);
      } finally {
        button.disabled = false;
      }
    };

    button.addEventListener('click', () => {
      void execute();
    });

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void execute();
      }
    });
  }

  async onload() {
    await this.loadSettings();
    this.addSettingTab(new IsbnCrawlerSettingTab(this.app, this));
    this.registerMarkdownCodeBlockProcessor('isbn-crawler', (source, el, ctx) => {
      void source;
      this.renderTemplateWidget(el, ctx.sourcePath);
    });

    this.addCommand({
      id: 'isbn-fill',
      name: 'Buchseite aus template und isbn erzeugen',
      callback: async () => {
        const input = await askForIsbn(this);
        if (!input.trim()) {
          new Notice('Keine isbn eingegeben.');
          return;
        }

        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) {
          new Notice('Bitte zuerst die template-seite oeffnen.');
          return;
        }

        new Notice('Isbn wird abgefragt...');
        try {
          const file = await this.createBookPageFromTemplate(input, activeFile.path);
          await this.app.workspace.getLeaf(true).openFile(file);
          new Notice(`Buchseite gespeichert: ${file.path}`);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
          new Notice(`Isbn-abfrage fehlgeschlagen: ${message}`);
          console.error('isbn-crawler error', error);
        }
      },
    });

    this.addCommand({
      id: 'isbn-create-example-template',
      name: 'Beispiel-template seite erstellen',
      callback: async () => {
        try {
          await this.createExampleTemplatePage();
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
          new Notice(`Template-erstellung fehlgeschlagen: ${message}`);
          console.error('isbn-crawler error', error);
        }
      },
    });
  }

  async loadSettings(): Promise<void> {
    const data = (await this.loadData()) as Partial<IsbnCrawlerSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(data ?? {}),
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
