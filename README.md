# Yaffa16.github.io
my website
https://yaffa16.github.io

Jiyo aur Jeene do 

## Adding a new project

1. Copy `work/_template.html` to `work/<year>/<file>.html` (for example `work/2026/My_New_Work.html`) and fill it in.
2. Put the project's main picture next to it as `work/<year>/<file>.jpg`.
   (Optional: a tidier thumbnail at `assets/wide/<file>.jpg` is used first if it exists.)
3. Add one line to `works/projects.js`, in its year:

   ```js
   { year: 2026, title: 'My New Work', file: 'My_New_Work', date: '2026-04' },
   ```

That's all: the works page prints it on the paper with the others, and adds a link to the list of years if the year is new.
