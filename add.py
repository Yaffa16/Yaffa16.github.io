#!/usr/bin/env python3
"""Add things to the website without touching any HTML.

    python3 add.py            a little menu
    python3 add.py project    a new project on the works page
    python3 add.py blog       a new blog post
    python3 add.py cv         open the CV text (also: press, bio, contact)
    python3 add.py serve      show the site at http://localhost:8000

Run it from the website's folder. Nothing is ever deleted or overwritten.
"""
import datetime, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)


def ask(question, default=''):
    text = input(f'{question}' + (f' [{default}]' if default else '') + ': ').strip().strip('\'"')
    return text or default


def open_in_editor(path):
    print(f'\n  → {os.path.relpath(path, ROOT)}')
    cmd = ['open', '-t', path] if sys.platform == 'darwin' else ['xdg-open', path] if shutil.which('xdg-open') else None
    if cmd:
        subprocess.run(cmd)


def slug(title):
    s = re.sub(r'[^A-Za-z0-9]+', '_', title).strip('_')
    return s or 'New_Project'


def project():
    print('\nNew project\n')
    title = ask('Title (as shown on the works page)')
    if not title:
        sys.exit('A title is needed.')
    year = ask('Year', str(datetime.date.today().year))
    month = ask('Month, as a number (empty if you do not know)')
    cover = os.path.expanduser(ask('Main picture — drag the file into this window (empty to add it later)'))
    selected = ask('Show it under "selected works" too? (y/n)', 'n').lower().startswith('y')
    name = slug(title)
    page = P('content', 'projects', name + '.md')
    if os.path.exists(page):
        sys.exit(f'There is already a project called {name}. Pick another title.')

    # 1. the text of its page
    template = open(P('content', 'projects', '_template.md'), encoding='utf8').read()
    template = re.sub(r'year: \d+', f'year: {year}', template, count=1).replace('PROJECT TITLE', title)
    open(page, 'w', encoding='utf8').write(template)

    # 2. its picture, in the folder of its year (made smaller if the Mac can do it)
    os.makedirs(P('work', year), exist_ok=True)
    if cover and os.path.isfile(cover):
        target = P('work', year, name + '.jpg')
        if shutil.which('sips'):
            subprocess.run(['sips', '-s', 'format', 'jpeg', '-Z', '1600', cover, '--out', target], capture_output=True)
        if not os.path.exists(target):
            shutil.copy(cover, target)
        print(f'  picture saved as work/{year}/{name}.jpg')
    elif cover:
        print('  (could not find that picture — put it at work/%s/%s.jpg yourself)' % (year, name))

    # 3. its line in works/projects.js
    quoted = title.replace('\\', '\\\\').replace("'", "\\'")
    line = f"    {{ year: {year}, title: '{quoted}', file: '{name}', link: 'work/project.html?p={name}'"
    if month.isdigit() and 1 <= int(month) <= 12:
        line += f", date: '{year}-{int(month):02d}'"
    if selected:
        line += ', selected: true'
    line += ' },\n'
    path = P('works', 'projects.js')
    src = open(path, encoding='utf8').read().split('\n')
    same = [i for i, l in enumerate(src) if re.match(r'\s*\{\s*year:\s*%s\b' % year, l)]
    if same:
        src.insert(same[-1] + 1, line.rstrip('\n'))
    else:
        end = max(i for i, l in enumerate(src) if l.strip() == '];')
        src[end:end] = ['', line.rstrip('\n')]
    open(path, 'w', encoding='utf8').write('\n'.join(src))

    print(f'\nDone. The project is on the works page. Next:\n'
          f'  1. write its text in content/projects/{name}.md (it opens now)\n'
          f'  2. put its pictures and videos in work/{year}/ and list them in that file\n'
          f'  3. python3 add.py serve — and look at localhost:8000/works/\n')
    open_in_editor(page)


def blog():
    print('\nNew blog post\n')
    title = ask('Title (empty for just the date)')
    day = ask('Date', datetime.date.today().isoformat())
    path = P('content', 'blog.md')
    text = open(path, encoding='utf8').read()
    heading = f'## {day}' + (f' · {title}' if title else '')
    new = f'{heading}\n\nWrite here.\nA new line is a new line.\n\n'
    m = re.search(r'^## ', text, re.M)
    text = text[:m.start()] + new + text[m.start():] if m else text.rstrip('\n') + '\n\n' + new
    open(path, 'w', encoding='utf8').write(text)
    print('Added at the top of the blog. Replace "Write here." with your post, then save.')
    open_in_editor(path)


def serve():
    import http.server, socketserver, threading, webbrowser
    os.chdir(ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('', 8000), http.server.SimpleHTTPRequestHandler) as httpd:
        print('Open http://localhost:8000 — press Ctrl+C to stop.')
        threading.Timer(0.6, lambda: webbrowser.open('http://localhost:8000/works/')).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


PAGES = {'cv': 'cv.md', 'press': 'press.md', 'bio': 'bio.md', 'contact': 'contact.md'}
if __name__ == '__main__':
    what = sys.argv[1].lower() if len(sys.argv) > 1 else ''
    if not what:
        print('What do you want to do?\n  1  add a project\n  2  write a blog post\n  3  edit the CV\n  4  edit the press page\n  5  edit the bio\n  6  edit the contact page\n  7  see the site (localhost:8000)')
        what = {'1': 'project', '2': 'blog', '3': 'cv', '4': 'press', '5': 'bio', '6': 'contact', '7': 'serve'}.get(input('\nNumber: ').strip(), '')
    if what == 'project': project()
    elif what == 'blog': blog()
    elif what == 'serve': serve()
    elif what in PAGES: open_in_editor(P('content', PAGES[what]))
    else: print(__doc__)
