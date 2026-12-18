# Weird With Code — how to edit this website

weirdwithcode.com is a plain website: no build step, nothing to install. You change a text file, save it, reload the page. Then you push.

Everything below is done in **Terminal**, inside this folder (`Yaffa16-website`).

---

## 1. See the site while you work

```
python3 -m http.server 8000
```

Open **http://localhost:8000** in the browser. Leave Terminal running; stop it with `Ctrl+C`.
(`python3 add.py serve` does the same and opens the works page.)

After every change: reload the page. If you still see the old version, hard-reload with **Cmd+Shift+R**.

> The site must be opened through `localhost:8000`. Double-clicking an `.html` file will not show the text pages.

---

## 2. Quick helper: `python3 add.py`

| I want to…                  | type                      |
|-----------------------------|---------------------------|
| add a project               | `python3 add.py project`  |
| write a blog post           | `python3 add.py blog`     |
| edit the CV                 | `python3 add.py cv`       |
| edit press / bio / contact  | `python3 add.py press` (or `bio`, `contact`) |
| look at the site            | `python3 add.py serve`    |

Or type just `python3 add.py` and pick a number. It asks a few questions, makes the files, and opens the text for you.

---

## 3. Change the words of a page

The words of these pages live in plain text files in the **`content/`** folder:

| Page     | File to edit         |
|----------|----------------------|
| CV       | `content/cv.md`      |
| Press    | `content/press.md`   |
| Blog     | `content/blog.md`    |
| Bio      | `content/bio.md`     |
| Contact  | `content/contact.md` |

Open the file in any text editor (TextEdit works: Format → Make Plain Text), change it, save, reload the page.

### How to write in these files

```
# Page title                      (one per page, first line)
## A section heading              (shown on the left with a thin line above)

A paragraph.
A new line inside it stays a new line.

A blank line starts a new paragraph.

**bold**   *italic*   [link text](https://example.com)
Web addresses and e-mail addresses become links by themselves.

- a list
- of things

1. a numbered
2. list

![what the picture shows](picture.jpg)
![a video](clip.mp4)
![a video that plays by itself, silent, in a loop](clip.mp4 "loop")
![a sound](voice.mp3)

<!-- a note to yourself: not shown on the page -->
```

Good to know:
- Pictures that follow each other sit side by side. Pictures live next to the page's `.md` file (blog: put them in `content/` and write `![x](blog/photo.jpg)`; projects: see below).
- Real HTML also works, for example an embedded video: put the `<iframe …>` on a line of its own.
- Links inside the site start with `/`, like `[all works](/works/)`.

### CV
Edit `content/cv.md`. Years and sections are `##` headings. To add a new project to the CV, copy an existing entry and change it.
(The phone number is left out on purpose — the site is public.)

### Blog
The blog is empty on purpose. To write a post: `python3 add.py blog`, or add this at the top of `content/blog.md`:

```
## 2026-01-31 · Title of the post

The text of the post.
```

A post is a `##` heading that starts with a date. Newest shows first, whatever order you type them. To remove a post, delete its heading and text.

---

## 4. Add a project

```
python3 add.py project
```

It asks for the title, year, month and the main picture (drag the picture into the Terminal window), and then:

1. makes **`content/projects/<Name>.md`** — the text of the project's page; it opens for you to write,
2. saves the main picture as **`work/<year>/<Name>.jpg`** — that's the picture on the roll of paper,
3. adds one line to **`works/projects.js`** — that's what puts it on the works page.

Then write the project page. Put the project's pictures and videos in the folder **`work/<year>/`** and list them in its `.md` file:

```
<!-- year: 2026 -->
# Name of the project

**Where, with whom, 2026**

What the work is, in a few sentences.

## How it works

More text.

![first picture](Name_1.jpg)
![second picture](Name_2.jpg)
![a video](Name_video.mp4)
```

(The `<!-- year: 2026 -->` line at the very top tells the page where the pictures are. Leave it as it is.)

### Doing it by hand instead
1. Copy `content/projects/_template.md` to `content/projects/My_Work.md` and write it.
2. Put the main picture at `work/2026/My_Work.jpg`.
3. Add one line to `works/projects.js`, among the others of the same year:

```js
{ year: 2026, title: 'My Work', file: 'My_Work', link: 'work/project.html?p=My_Work' },
```

Optional extras on that line: `date: '2026-03'` (the month), `selected: true` (also under "selected works").

### Change or remove a project
- **Rename it / change its month:** edit its line in `works/projects.js`.
- **Remove it from the works page:** delete its line in `works/projects.js`. (Delete its files too if you like.)
- **Order:** within a year, projects appear in the order of the lines. Years sort themselves, newest first.
- **Change its picture on the roll:** replace `work/<year>/<Name>.jpg`.

### The older projects
The projects made before this system (`work/2025/Kamuna.html`, …) are ordinary HTML pages and still work. Edit the text between `<main>` and `</main>` in that file. Their line in `works/projects.js` has no `link`, so they open `work/<year>/<file>.html`.

---

## 5. Pictures and videos: keep them small

The site loads fast only if files are small.
- Pictures: about 1600 px wide, `.jpg`, a few hundred KB. (`python3 add.py project` shrinks the main picture on a Mac.)
- Videos: `.mp4`, ideally under 10 MB each.
- File names: letters, numbers, `_` and `-`. No spaces.

---

## 6. Put it online

When you are happy with how it looks on localhost:

```
git add -A
git commit -m "update"
git push
```

The site updates by itself a minute or two later (GitHub Pages). Reload `weirdwithcode.com` with Cmd+Shift+R.

If `git push` is refused ("rejected", "non-fast-forward"): run `git pull --rebase` and then `git push` again.
Remember to include **new folders** — `git add -A` does.

---

## 7. If something looks wrong

| What you see | What to do |
|--------------|-----------|
| An old version of a page | Hard-reload: Cmd+Shift+R |
| "Could not find the text for this page" | The `.md` file is missing online → did you `git add -A` and push the `content/` folder? Locally: is the server running from this folder? |
| "This page cannot be opened straight from the folder" | Open it through `http://localhost:8000`, not by double-clicking |
| A picture is missing on a project page | Is the file in `work/<year>/`? Is the name in the `.md` exactly the same (capitals count)? |
| The new project is not on the works page | Is its line in `works/projects.js`, with a comma at the end, and the right `year`? |
| Page is blank | Open the browser's console (Cmd+Option+J) and look for a red message; a missing comma in `works/projects.js` is the usual cause |

---

## 8. What is where

```
index.html             the landing page (falling words)      assets/js/home.js
works/                 the works page (the roll of paper)    assets/js/works.js
works/projects.js      the list of all projects              ← you edit this (or add.py does)
work/<year>/           pictures, videos and the older project pages of that year
work/project.html      the one page that shows every new project from its .md file
work/bio.html, work/contact.html, extras/   the pages that show content/*.md
content/               ALL the words you edit
assets/js/content.js   turns the .md files into pages (no need to touch)
assets/css/            how it looks
add.py                 the helper
CNAME                  the domain name (do not delete)
```
