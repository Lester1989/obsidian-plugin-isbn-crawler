# ISBN Crawler Benutzerhandbuch (einfaches Deutsch)

## Wofuer ist das Plugin?

Mit ISBN Crawler kannst du aus einer ISBN automatisch Buchdaten holen und daraus eine neue Buch-Notiz erstellen.

Du bestimmst selbst das Layout mit einer Vorlagen-Notiz.

## Schnellstart

1. Erstelle eine neue Notiz als Vorlage, zum Beispiel Buch Vorlage.
2. Schreibe Platzhalter in die Notiz, zum Beispiel {{titel}}, {{autor}}, {{isbn}}.
3. Fuege diesen Block in die Vorlage ein:

```isbn-crawler
```

4. Wechsle in die Vorschau oder Live Preview.
5. Trage eine ISBN ein und klicke auf Buchseite erstellen.
6. Es wird eine neue Notiz im Zielordner angelegt.

## Schritt-fuer-Schritt mit Screenshot-Hinweisen

### Schritt 1: Vorlage erstellen

- Erstelle eine Notiz mit deinem Wunsch-Layout.
- Beispiel:

```markdown
# {{titel}}

Autor: {{autor}}
Verlag: {{verlag}}
ISBN: {{isbn}}
Cover: {{cover_embed}}

## Klappentext
{{klappentext}}
```

Screenshot 1: Vorlage mit Platzhaltern in Obsidian.

### Schritt 2: Plugin-Block einfuegen

Fuege am Ende (oder am Anfang) der Vorlage ein:

```isbn-crawler
```

Screenshot 2: isbn-crawler Block in der Vorlage.

### Schritt 3: ISBN eingeben

- Oeffne die Vorlage in Live Preview.
- Gib die ISBN ein.
- Klicke auf Buchseite erstellen.

Screenshot 3: Eingabefeld und Button im Plugin-Widget.

### Schritt 4: Ergebnis pruefen

- Die neue Notiz wird automatisch geoeffnet.
- Der Inhalt entspricht deinem Vorlagen-Layout.
- Platzhalter sind ersetzt.

Screenshot 4: Fertige erzeugte Buch-Notiz.

## Wichtige Platzhalter

- {{titel}}
- {{autor}}
- {{verlag}}
- {{isbn}}
- {{genre}}
- {{reihe}}
- {{band}}
- {{erscheinungsdatum}}
- {{klappentext}}
- {{cover_embed}} (lokales Bild als Obsidian-Embed)
- {{cover_url}} (gleiches Verhalten wie cover_embed)
- {{cover_local_path}}
- {{cover_remote_url}}
- {{quellen}}

Hinweis:

- Schreibweise mit Bindestrich geht auch, zum Beispiel {{cover-embed}}.

## Cover-Bilder: Einstellungen

Im Plugin gibt es zwei wichtige Optionen:

1. Cover download aktivieren
- Ein: Cover wird lokal gespeichert und eingebettet.
- Aus: Kein lokales Cover-File.

2. Cover speicherordner
- Leer: Cover kommt in denselben Ordner wie die erzeugte Notiz.
- Gefuellt: Cover kommt in den angegebenen Ordner, zum Beispiel assets/covers.

Screenshot 5: Plugin-Einstellungen fuer Cover.

## Typische Beispiele

### Beispiel A: Minimal

```markdown
# {{titel}}
{{autor}}
ISBN: {{isbn}}
```

### Beispiel B: Mit Cover und Klappentext

```markdown
# {{titel}}

{{cover_embed}}

Autor: {{autor}}
Verlag: {{verlag}}

## Klappentext
{{klappentext}}
```

### Beispiel C: Serienbuch

```markdown
# {{titel}}
Reihe: {{reihe}}
Band: {{band}}
Genre: {{genre}}
```

## Fehlerbehebung

### Es wird keine neue Notiz erstellt

- Pruefe, ob die ISBN gueltig ist (10 oder 13 Zeichen).
- Pruefe, ob du in der richtigen Vorlagen-Notiz bist.

### Cover wird nicht angezeigt

- Schalte Cover download aktivieren ein.
- Pruefe den Cover speicherordner.
- Manche Quellen liefern kein Cover oder falschen Inhalt.

### Platzhalter bleiben stehen

- Schreibweise pruefen (zum Beispiel {{titel}}).
- Unbekannte Platzhalter werden nicht automatisch entfernt.

## Tipps fuer Nicht-Techniker

- Starte mit einer sehr einfachen Vorlage.
- Erweitere Platzhalter Schritt fuer Schritt.
- Nutze eine Test-Notiz fuer neue Layout-Ideen.

## Kurz-Checkliste

- Vorlage mit Platzhaltern erstellt
- isbn-crawler Block eingefuegt
- ISBN eingegeben
- Ergebnisnotiz geprueft
- Cover-Einstellungen passend gesetzt
