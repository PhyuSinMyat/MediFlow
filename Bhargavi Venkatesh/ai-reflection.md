# AI Reflection

## Where AI added real value

1. Building the WhatsApp communication hub

AI helped turn the project from a basic portal into a more complete operational tool. It supported the implementation of the WhatsApp-based leave management flow, emergency shift replacement, shift reminders, leave-approved notifications, director alerts, and the single-number communication model. It also helped create the supporting backend logic for storing requests, processing replies, and testing the flow end-to-end. This was one of the clearest examples of AI increasing speed because many of these workflows involved repetitive route setup, state checks, and message handling that would otherwise have taken a long time to build manually.

2. Migrating the project to a real database

The biggest technical shift in the project was moving away from in-memory storage and into MongoDB. AI helped design the data model, create the Mongoose schemas and migration logic, and rewrite the backend to use persistent storage instead of temporary in-memory arrays. This was not only a productivity gain but also a quality improvement because it allowed the application to survive restarts and behave more like a real system. AI also helped identify a genuine bug during migration: duplicate shift IDs were overwriting earlier records, which caused data loss. Catching that issue was especially valuable because it was not obvious at first glance.

3. Implementing real authentication and secure backend behaviour

One of the strongest examples of AI adding value was when it exposed that the existing login flow was not actually secure. The project initially had a frontend-only login experience that did not properly verify users on the backend. AI helped build a more complete authentication system with hashed passwords, JWT-based authentication, protected routes, session checks, and password update support. This was important because it improved the application beyond simply making it work; it made it more robust and closer to a real production-style system.

4. Improving the project documentation and technical clarity

As the system evolved, the documentation became outdated and inconsistent with the actual implementation. AI helped rewrite the project documentation so that it aligned with the real codebase instead of describing older or incorrect architecture. That was valuable because it made the project easier to understand, especially when the implementation had changed significantly from the original plan. It also showed that AI is useful not only for writing code but also for helping maintain the broader project context.

5. Supporting the conflict detection and resolution system

AI also helped build a more advanced conflict detection workflow for the scheduling system. It assisted with creating detectors for overwork, rest-period violations, and other scheduling issues, and later helped expand that into a more enterprise-style resolution system with recommendation logic, resolution actions, and history tracking. This part of the project showed how AI can help move from a simple feature into something more sophisticated when guided carefully.

## Where I rejected or changed AI suggestions

1. I did not let the feature scope expand without purpose

There were several moments where AI suggested implementing more features or expanding the system further. I chose not to accept every idea blindly. For example, I did not want to keep adding new employee-facing features just because the system could support them. I preferred to keep the project focused on the core operational workflow and avoid overbuilding unnecessary UI or functionality. This helped me maintain clarity and avoid turning the project into something too broad.

2. I changed the direction of the product several times

The project evolved a lot through the process. The original WhatsApp hub idea changed several times as I moved from wellness and peer support ideas to announcements and then removed those features entirely. AI often produced workable implementations quickly, but I had to decide which version still matched the actual purpose of the project. That taught me that AI is good at implementing ideas, but the final product still needs a human decision about what matters most.

3. I chose the practical architecture over the easiest one

AI initially suggested options that were simpler or more convenient, but I had to make decisions based on the environment and the reality of the project. For example, I chose to move to MongoDB Atlas rather than continue trying to force a local installation when disk space and system constraints made that difficult. I also had to handle environment and network issues that were not caused by the code, such as VPN or campus network restrictions affecting database access. These experiences showed me that AI can suggest a solution, but the surrounding context still matters a great deal.

4. I was careful about testing and avoiding harmful side effects

One important lesson was that AI-generated changes can cause real problems if they are tested carelessly. In the conflict detection work, AI helped build many useful features, but it also became clear that some test scenarios could trigger real notifications or alter live data in ways that were not appropriate. I had to be more deliberate about how I tested the system, especially when it involved live communication or scheduling changes. This reinforced the importance of human judgment and safe validation.

5. I did not rely on AI to write my own reflection or judgment

The reflection itself was one of the clearest moments where I had to take control. AI could provide a structure or starting point, but it could not replace my own evaluation of what I learned. This was important because the assignment is not only about what the project contains, but also about how I understand and critique the role of AI in building it.

## Overall

Overall, AI was most useful as a development partner rather than as a replacement for decision-making. It accelerated the implementation of several major features, including the WhatsApp workflows, database migration, authentication, documentation updates, and the conflict detection system. However, the project also showed that AI works best when it is guided by clear judgment, testing, and context. I had to decide what features to keep, what to remove, how to adapt the implementation to fit the project, and how to verify that the results were actually correct.

The biggest lesson from this project is that AI can make software development faster and more efficient, but it still needs human oversight. It can generate code quickly, identify gaps, and suggest improvements, yet it cannot fully replace the need for critical thinking, practical reasoning, and careful validation. In this project, the real value came from combining AI's speed with my own judgment about the product, the users, and the technical risks.
