# Adding a chapter
1. Copy any `content/cNN.js`, keep the shape, use new ids, and add its `<script>` line in `index.html` before `stretch.js`.
2. In every question the first option is the right one; the app shuffles.
3. Lesson fields: `id, t, pp[from,to], aim, brief{idea,pts[[text,page]],why,ex,note?}, chk[question,options,hint,why], text[[paragraph,page]], quote[words,page,meaning], q[type d|r|i|m,question,options,hint,why,page], v[word,pos,meaning,"" (unused),"example with *word*",family,collocation,synonym,antonym], g{n,s,r,x[[sentence with ___,answer|alternative,hint]]}, tf[[statement,1|0,why,page]], ord[steps], inf, ls[script,[[question,options,hint,why]]], sh["a / b"], say[2], wr, fin, case, key[3]`.
4. Add page notes in `content/notes.js`, four detail questions per lesson and one common mistake in `content/details.js`.
5. Add a study card for every page in `content/study.js`: `i` the idea explained, `w` 6–9 expressions copied exactly from the page with their meaning there, `s` a short sentence from the page and how it works, `d` one action for today. Add one `RESEARCH` note per lesson: title, finding, use. Keep quotes short; never add the full text of a page.
   Also add the page to `content/explain.js`: one short explanation in your own words for every part, as `[first paragraph, last paragraph, text]`. The last part must end at the last paragraph of the page.
6. Raise `V` in `sw.js`, so open devices get the new files.
