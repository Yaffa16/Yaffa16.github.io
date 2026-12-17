// ============================================================
//  YOUR PROJECTS — the works page is built from this list.
// ============================================================
//
//  To add a project, the easy way:   python3 add.py project
//    It writes content/projects/<file>.md (the text of the project's page), puts the
//    picture at work/<year>/<file>.jpg, and adds the line below for you.
//
//  By hand: copy content/projects/_template.md to content/projects/<file>.md, put the picture at
//    work/<year>/<file>.jpg (or a smaller copy at assets/wide/<file>.jpg — used first if it exists),
//    and add one line below, in the year it belongs to, with  link: 'work/project.html?p=<file>'.
//    The works page prints it on the paper with the others, and adds a link to the
//    list of years if that year isn't there yet.
//
//  Each line:
//    year   the year it was made / shown                      (required)
//    title  the name shown on the works page                  (required)
//    file   the file name of its page, without .html          (required)
//    date   'YYYY-MM' if you know the month, e.g. '2025-11'   (optional)
//    until  'YYYY-MM' if it ran over several months           (optional)
//    image  a different picture, path from the site root      (optional)
//    link   the page to open: for new projects  'work/project.html?p=<file>'  (older ones open work/<year>/<file>.html)
//    selected  true to show it under "selected works" too       (optional)
//
//  Within a year, projects show in the order they're listed here.
//  Years are sorted automatically, newest first.
//  Remember the comma at the end of each line.

window.PROJECTS = [
    { year: 2025, title: 'Doodly Do', file: 'Animated_Drawings', selected: true },
    { year: 2025, title: 'Electronic Petting Zoo', file: 'Electronic_Petting_Zoo', date: '2025-11', selected: true },
    { year: 2025, title: 'Bring Your Own Model', file: 'Bring_Your_Own_Model' },
    { year: 2025, title: 'Terms of Confession', file: 'Terms_Of_Confession' },
    { year: 2025, title: 'Plant Based Playing', file: 'OHL_Plants', date: '2025-03' },
    { year: 2025, title: 'Kamuna', file: 'Kamuna' },
    { year: 2025, title: 'Interplanetary Texting', file: 'Interplanetary_Texting' },

    { year: 2024, title: 'Voice Box', file: 'voice_box', date: '2024-11' },
    { year: 2024, title: 'Flatware Hardware Software Wetware', file: 'Flatware_Hardware_Software_Wetware', date: '2024-05', selected: true },
    { year: 2024, title: 'Meme Me', file: 'meme_me' },

    { year: 2023, title: 'Isle of Coding', file: 'isle_of_coding' },
    { year: 2023, title: 'If You Think You Are Sleeping', file: 'if_you_think_you_are_sleeping' },
    { year: 2023, title: 'Leibinger Innovationspreis', file: 'berthold_leibinger', date: '2023-08' },

    { year: 2022, title: 'Taming AI', file: 'taming_ai' },
    { year: 2022, title: 'Agents', file: 'agents', selected: true },
    { year: 2022, title: 'Botcast', file: 'botcast', selected: true },
    { year: 2022, title: 'Stallwächter Party', file: 'berlin_stallwachter_party' },

    { year: 2019, title: 'Memory Holes', file: 'memory_holes' },

    { year: 2017, title: 'Bindu', file: 'bindu' },
    { year: 2017, title: 'Prayer Room', file: 'prayer_room' },
    { year: 2017, title: 'ST+ART Mumbai', file: 'start_festival', date: '2017-11', until: '2017-12' },

    { year: 2016, title: 'Reflections', file: 'reflections' },
];
