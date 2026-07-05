# AI Reflection


## Where AI added real value

**1. Database migration (`ai-logs/claude/2026-07-03-...`, item 2)**
Context: AI designed 7 MongoDB collections from the actual in-memory data
shapes already in the codebase, wrote the migration script, and caught a
real pre-existing bug (duplicate shift IDs from a `Date.now()` collision)
that had silently lost 7 records — recovered them before you'd have
noticed they were gone.
> Your reflection: 
The database migration was one of the areas where AI saved me the most time. If I had migrated the in-memory data to MongoDB manually, I would have needed to inspect every data structure, create the collections myself, write the migration logic, and then verify that nothing was lost during the process. That would have taken many hours and there was still a high chance of making mistakes.
What impressed me most was that AI detected a duplicate shift ID issue caused by the Date.now() implementation, which had already caused records to be overwritten without me noticing. Recovering those missing records made me realise that automated tools can sometimes identify hidden issues that are easy to overlook. At the same time, it also taught me not to blindly trust AI-generated migrations. Even though AI caught this bug, I still believe migrations should always be verified by checking the migrated data and testing the application afterwards.
**2. Full authentication implementation (item 8)**
Context: You asked for an "Excellent" grade against a rubric; AI's own
research surfaced that login had no real backend check at all, and built
JWT auth, protected routes, and password hashing end-to-end without being
asked for those specific pieces by name.
> Your reflection: 
Before this task, I knew the login system was fairly basic, but I did not realise how incomplete it actually was from a security perspective. My focus had mainly been on making the application function correctly rather than thinking about proper authentication.
When I asked AI to help me achieve an "Excellent" grade, it identified missing security features that I had not explicitly requested, such as JWT authentication, password hashing, protected routes and backend verification. I found it interesting that a grading-focused prompt uncovered a genuine security weakness instead of a security-specific prompt. This showed me that AI can evaluate a project more holistically rather than only responding literally to my request. However, I still reviewed the implementation to understand how each component worked instead of simply accepting it.

**3. Design docs rewrite (item 8)**
Context: `database-schema.md`, `api-documentation.md`, and `use-cases.md`
described a system that was never built (Postgres, different API routes,
password auth that didn't exist). AI rewrote them to match the real code
instead of just noting the mismatch.
> Your reflection: 
Over time, the project evolved significantly, but the documentation was not updated alongside the code. As a result, documents such as the database schema, API documentation and use cases described an application that no longer existed. They still referenced PostgreSQL, outdated API endpoints and authentication methods that had never actually been implemented.
AI helped by rewriting the documentation so that it accurately reflected the current implementation instead of simply pointing out the inconsistencies. This made me realise that documentation should be maintained continuously rather than being treated as something completed at the beginning of a project. I think this was mainly a process issue rather than an AI issue. The documentation became outdated because development moved faster than documentation updates.

## Where you rejected or significantly changed an AI suggestion

This is the part that actually demonstrates judgment. Some concrete
candidates from this project — pick the ones that are real for you, and
add any that aren't listed:

**1. Local vs. cloud MongoDB**
AI recommended SQLite first (safest given your low disk space), then
recommended cloud MongoDB Atlas over a local install once you picked
MongoDB. You initially chose local install anyway, which then failed
exactly as predicted (`winget install` errored with "no space left").
> Your reflection: 
Initially, I preferred installing MongoDB locally because I wanted everything to run on my own computer without depending on an internet connection. Local development also felt more familiar to me. AI recommended using MongoDB Atlas instead because it recognised that my computer had very little available storage.
I still attempted the local installation first, but it failed with a disk space error exactly as AI had predicted. After that experience, I switched to MongoDB Atlas. Looking back, the important lesson was not simply that AI was correct. It was that I had a reasonable reason for trying the local installation first, and after testing it, I accepted that the cloud solution was the better choice for my situation.

**2. Scope of the "add CRUD to everything" request**
AI added full CRUD to Staff, Shifts, Leave Requests, and Emergency
Broadcasts, but explicitly declined to build a new Shifts management screen
from scratch since no UI surface existed for it yet.
> Your reflection: 
When I asked AI to implement CRUD functionality, it completed the existing management screens but declined to create a completely new Shift Management interface because no UI for that feature existed in the project. Initially I expected everything to be completed automatically, but after reviewing the response, I understood why AI drew that boundary.
I agree with that decision because adding CRUD to an existing interface is different from designing an entirely new feature. Creating a new management screen would involve additional design decisions that were outside the original request. This reminded me that AI should not assume project requirements that have not been defined.

**3. AI reflection document itself**
AI declined to write your reflective judgments for you in this file,
producing only a scaffold with prompts.
> Your reflection: 
When I asked AI to write this reflection, it initially produced only a scaffold instead of writing the reflective sections for me. At first I found this frustrating because it meant I still had work to do. However, after thinking about it, I believe it was the correct decision.
This assignment is intended to assess my own critical thinking and evaluation of AI usage. If AI generated convincing reflections without my input, it would be impossible for the assessment to distinguish between genuine understanding and automatically generated opinions. Writing the reflection myself forced me to think about what I actually learned throughout the project instead of simply submitting polished text.

**4. (Add your own)** — was there a moment where you looked at what Claude
produced and thought "no, that's not what I meant" or "that's technically
correct but not what I actually want"? What did you change, and why?
> Your reflection:
There were several occasions where the generated code worked technically but did not completely match the structure or style of my existing project. Instead of copying everything directly, I modified variable names, adjusted the component structure and changed parts of the implementation so they integrated better with my existing codebase.
This taught me that using AI effectively is not just about accepting its first answer. The best results came from reviewing the generated code, understanding it, and adapting it to fit the rest of the application rather than treating AI as a replacement for development.

## Overall

> Your reflection: 
Throughout this project, I would describe the work as a combination of AI performing the implementation work while I acted as the person directing, testing and validating the results. AI was very effective at generating repetitive code, creating database models, implementing authentication features and updating documentation. However, I still had to decide what features were needed, verify that the generated code actually worked, resolve integration issues and ensure that the final application satisfied the project requirements.
I think this is the appropriate balance for a software engineering project. AI should be used as a development assistant that increases productivity rather than as an automatic solution that replaces understanding. The project showed me that AI can often identify problems that I might overlook, but it can also make assumptions or produce solutions that require adjustment. The most valuable learning came from evaluating AI's suggestions critically instead of accepting them without question.