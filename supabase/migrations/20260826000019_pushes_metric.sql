-- Measure pushes, not commits.
--
-- GitHub's public events API no longer returns payload.size or a commits
-- array on PushEvent — only refs. Counting commits from it is impossible, and
-- inferring one commit per push would invent precision the data does not
-- have. A push is what the feed reliably reports, so a push is what we store.

update public.metric_definitions
   set slug = 'learning.pushes',
       display_name = 'Pushes'
 where slug = 'learning.commits' and user_id is null;
