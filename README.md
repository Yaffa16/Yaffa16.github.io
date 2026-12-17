# Yaffa16.github.io — weirdwithcode.com

A plain static site: no build step, nothing to install. Edit a text file, save, reload.

To look at it while you work, in this folder:

```
python3 add.py serve        # then open http://localhost:8000
```

When you are happy: `git add -A && git commit -m "update" && git push`.

## The easy way: `python3 add.py`

| you want to…            | run                      |
|-------------------------|--------------------------|
| add a project           | `python3 add.py project` |
| write a blog post       | `python3 add.py blog`    |
| change the CV           | `python3 add.py cv`      |
| change press / bio / contact | `python3 add.py press` (or `bio`, `contact`) |

Or just run `python3 add.py` and pick from the menu. It asks a few questions, makes the files, and opens the text for you.

## Where the words live — `content/`

Every text page is one plain text file. Change the file, reload the page. That is all.

| page            | file                                  |
|-----------------|---------------------------------------|
| CV              | `content/cv.md`                       |
| Press           | `content/press.md`                    |
| Blog            | `content/blog.md`                     |
| Bio             | `content/bio.md`                      |
| Contact         | `content/contact.md`                  |
| each new project | `content/projects/<Name>.md`         |

### How to write in them

```
# Page title
## A section heading
A paragraph. The next line stays a new line.

A blank line = a new paragraph.

**bold**   *italic*   [link text](https://example.com)
Web addresses and e-mail addresses turn into links by themselves.

- a list
- of things

![what the picture shows](picture.jpg)
![a video](clip.mp4)
![a video that plays by itself](clip.mp4 "loop")

<!-- a note to yourself, not shown on the page -->
```

* **Blog** — each `## 2026-01-31` heading is a post; the newest is shown first, in whatever order you type them. Pictures for a post: put them in `content/` (for example `content/blog/pic.jpg`) and write `![x](blog/pic.jpg)`.
* **CV / press** — a new line on the CV is just a new line (or `- item`) in `content/cv.md`. Years and sections are `##` headings.
* Real HTML also works anywhere in these files, for example an embedded video (`<iframe …>`) on a line of its own.

## A new project

```
python3 add.py project
```

It asks for the title, year, month and the main picture, then:

1. makes `content/projects/<Name>.md` — write the project's text there,
2. puts the main picture at `work/<year>/<Name>.jpg` (the picture on the works page),
3. adds one line to `works/projects.js`, so it is printed on the paper with the others.

Pictures and videos inside the project page: put the files in `work/<year>/` (next to the main picture) and list them in the `.md` file with `![…](file.jpg)`.

Doing it by hand instead: copy `content/projects/_template.md` to `content/projects/My_Work.md`, and add a line to `works/projects.js`:

```js
{ year: 2026, title: 'My Work', file: 'My_Work', link: 'work/project.html?p=My_Work' },
```

(`date: '2026-03'` and `selected: true` are optional; they are explained at the top of `works/projects.js`.)

The older project pages (`work/2025/*.html` and so on) are plain HTML and still work; they can stay as they are.

## What is where

```
index.html            the landing page (assets/js/home.js)
works/                the works page: the paper roll (assets/js/works.js), the list is works/projects.js
work/project.html     the one page that shows every new project from its .md file
work/<year>/…         pictures and videos of the projects of that year, and the older project pages
extras/               cv / blog / press pages (they only show content/*.md)
work/bio.html, work/contact.html
content/              ALL the words you edit
assets/js/content.js  turns the .md files into the page — you never need to touch it
assets/css/page.css   how every page looks
add.py                the helper above
```
