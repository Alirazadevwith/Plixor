TEACHER = ("demo.teacher@example.com", "Sarah Ahmed")

SECTIONS = [
    {
        "name": "BSCS-5A",
        "semester": "5",
        "rolls": "CS21",
        "students": [
            ("demo.student@example.com", "Ahmed Raza", 0.92),
            ("demo.ayesha@example.com", "Ayesha Khan", 0.96),
            ("demo.hamza@example.com", "Hamza Tariq", 0.72),
            ("demo.fatima@example.com", "Fatima Noor", 0.88),
            ("demo.usman@example.com", "Usman Javed", 0.58),
            ("demo.zainab@example.com", "Zainab Malik", 0.78),
            ("demo.bilal@example.com", "Bilal Ahmed", 0.66),
        ],
    },
    {
        "name": "BSSE-6B",
        "semester": "6",
        "rolls": "SE22",
        "students": [
            ("demo.hira@example.com", "Hira Saleem", 0.9),
            ("demo.danish@example.com", "Danish Iqbal", 0.62),
            ("demo.maryam@example.com", "Maryam Shah", 0.84),
            ("demo.saad@example.com", "Saad Qureshi", 0.74),
            ("demo.sana@example.com", "Sana Riaz", 0.94),
            ("demo.omar@example.com", "Omar Farooq", 0.68),
        ],
    },
]

NORMALIZATION = {
    "text": "Explain database normalization and why it matters.",
    "model": "Normalization removes redundancy and anomalies through 1NF, 2NF and 3NF.",
    "criteria": [
        ("Purpose", "Explains redundancy and anomalies", "redundancy,anomalies", 5),
        ("Normal forms", "Describes 1NF, 2NF and 3NF", "1NF,2NF,3NF", 5),
    ],
    "answers": [
        "Normalization organises data into related tables to remove redundancy and prevent update, insert and delete anomalies. 1NF requires atomic values, 2NF removes partial dependencies and 3NF removes transitive dependencies.",
        "Normalization splits a big table into smaller tables so data is not repeated. 1NF has atomic values and 2NF and 3NF remove dependencies.",
        "Normalization means making tables smaller so the database is cleaner.",
    ],
}

OBSERVER = {
    "text": "Explain the Observer pattern with a real example and one drawback.",
    "model": "A one-to-many dependency where subscribers are notified of changes, such as event listeners. Forgotten subscriptions can leak memory.",
    "criteria": [
        ("Mechanism", "Explains subject and observers", "subject,observers", 6),
        ("Example and drawback", "Gives a real use and a limitation", "listener,memory", 4),
    ],
    "answers": [
        "The Observer pattern defines a one-to-many relationship: when the subject changes, registered observers are notified. UI event listeners are an example. Forgotten subscriptions can leak memory.",
        "Observer notifies other objects when one object changes, for example button click listeners. It keeps classes loosely coupled.",
        "Observer is a pattern where objects watch each other.",
    ],
}


def mcq(text, correct, *others):
    return {"text": text, "correct": correct, "others": list(others)}


EXAMS = [
    {
        "section": "BSCS-5A", "title": "Midterm: Normalization & SQL", "subject": "Database Systems",
        "type": "mid", "minutes": 60, "graded_days_ago": 14,
        "mcqs": [
            mcq("Which normal form removes transitive dependencies?", "Third normal form", "First normal form", "Second normal form", "Unnormalized form"),
            mcq("Which clause filters groups after aggregation?", "HAVING", "WHERE", "ORDER BY", "DISTINCT"),
            mcq("A foreign key is used to", "Link rows between two tables", "Encrypt a column", "Sort query results", "Create a view"),
            mcq("Which command removes all rows but keeps the table?", "TRUNCATE", "DROP", "ALTER", "REVOKE"),
        ],
        "essay": NORMALIZATION,
    },
    {
        "section": "BSCS-5A", "title": "SQL Joins Quiz", "subject": "Database Systems",
        "type": "quiz", "minutes": 15, "graded_days_ago": 6,
        "mcqs": [
            mcq("Which join returns only matching rows?", "INNER JOIN", "LEFT JOIN", "FULL JOIN", "CROSS JOIN"),
            mcq("A LEFT JOIN keeps every row from", "The left table", "The right table", "Both tables", "Neither table"),
            mcq("A CROSS JOIN of 3 rows and 4 rows returns", "12 rows", "7 rows", "4 rows", "3 rows"),
            mcq("Which keyword names the join condition?", "ON", "BY", "WITH", "INTO"),
            mcq("A self join joins a table with", "Itself", "A view only", "An index", "A temporary file"),
        ],
    },
    {
        "section": "BSSE-6B", "title": "Design Patterns Midterm", "subject": "Software Engineering",
        "type": "mid", "minutes": 60, "graded_days_ago": 10,
        "mcqs": [
            mcq("Which pattern ensures only one instance of a class?", "Singleton", "Factory", "Adapter", "Decorator"),
            mcq("Which pattern converts one interface into another?", "Adapter", "Observer", "Strategy", "Proxy"),
            mcq("The Strategy pattern lets you", "Swap algorithms at runtime", "Create a single object", "Cache rows", "Format code"),
            mcq("Factory methods are mainly about", "Object creation", "Sorting", "Network security", "Testing"),
        ],
        "essay": OBSERVER,
    },
    {
        "section": "BSSE-6B", "title": "Agile Practices Quiz", "subject": "Software Engineering",
        "type": "quiz", "minutes": 15, "graded_days_ago": 3,
        "mcqs": [
            mcq("Who owns the product backlog in Scrum?", "Product Owner", "Scrum Master", "Developer", "Stakeholder"),
            mcq("A sprint retrospective focuses on", "Improving the team process", "Demoing features", "Estimating budget", "Hiring"),
            mcq("Kanban limits", "Work in progress", "Team size", "Release count", "Code length"),
            mcq("Which is an Agile value?", "Responding to change", "Following a fixed plan", "Heavy documentation", "Contract first"),
        ],
    },
    {
        "section": "BSCS-5A", "title": "Transactions & Concurrency Quiz", "subject": "Database Systems",
        "type": "quiz", "minutes": 20, "open_for_days": 14,
        "mcqs": [
            mcq("Which ACID property means all or nothing?", "Atomicity", "Consistency", "Isolation", "Durability"),
            mcq("Reading uncommitted data is called a", "Dirty read", "Deadlock", "Phantom key", "Index scan"),
            mcq("COMMIT is used to", "Save a transaction permanently", "Undo a transaction", "Lock a database", "Delete a log"),
        ],
    },
    {
        "section": "BSSE-6B", "title": "REST API Design Quiz", "subject": "Web Engineering",
        "type": "quiz", "minutes": 20, "open_for_days": 14,
        "mcqs": [
            mcq("Which HTTP method should not change server data?", "GET", "POST", "DELETE", "PATCH"),
            mcq("Which status code means a resource was created?", "201", "200", "404", "500"),
            mcq("REST resources are identified by", "URIs", "Cookies", "Ports only", "Threads"),
        ],
    },
    {
        "section": "BSCS-5A", "title": "Final Examination", "subject": "Database Systems",
        "type": "final", "minutes": 120, "draft": True,
        "mcqs": [mcq("Which structure do most database indexes use?", "B-tree", "Stack", "Queue", "Linked list")],
    },
]

ASSIGNMENTS = [
    {
        "section": "BSCS-5A", "title": "ER Diagram Design Report", "graded_days_ago": 7,
        "instructions": "Design an ER model for a university library and justify your keys and relationships.",
        "model": "Entities Member, Book, Copy and Loan with keys, cardinality and normalization.",
        "criteria": [
            ("Entities and keys", "Identifies entities with primary keys", "entity,primary key", 10),
            ("Relationships", "Explains cardinality and foreign keys", "cardinality,foreign key", 10),
        ],
        "answers": [
            "The library system has Member, Book, Copy and Loan entities. A book has many copies and each loan links one member to one copy. Primary keys are member_id, isbn, copy_id and loan_id, with foreign keys from Loan to Member and Copy.",
            "My ER diagram has members, books and loans. A member can borrow many books and each loan has a date. I used ids as primary keys and foreign keys in the loan table to connect them.",
            "The diagram shows books and members in a library with some relationships between them and a few attributes listed for each one of the entities, without keys or cardinality.",
        ],
    },
    {
        "section": "BSSE-6B", "title": "Requirements Specification", "graded_days_ago": 4,
        "instructions": "Write functional and non-functional requirements for a course registration system.",
        "model": "Numbered, testable functional and non-functional requirements with priorities.",
        "criteria": [
            ("Functional", "Clear and testable functions", "functional,use case", 10),
            ("Non-functional", "Measurable quality targets", "performance,security", 10),
        ],
        "answers": [
            "Functional requirements: students register, enrol in courses and view results; teachers publish grades. Non-functional requirements: pages load within two seconds, the system supports 500 users, passwords are hashed and availability is 99.5 percent.",
            "The system lets students register and see grades and lets teachers upload marks. It should be fast and secure, and I listed use cases for students and teachers.",
            "The system is for a university. Students and teachers can log in and use it to see their information whenever they need it during the semester.",
        ],
    },
    {
        "section": "BSCS-5A", "title": "Query Optimisation Case Study", "open_for_days": 14,
        "instructions": "Analyse a slow query and propose indexes with their trade-offs.",
        "model": "Use the execution plan, add selective indexes and weigh the write cost.",
        "criteria": [
            ("Analysis", "Reads the execution plan", "execution plan,scan", 10),
            ("Proposal", "Justifies indexes and costs", "index,write cost", 10),
        ],
    },
    {
        "section": "BSSE-6B", "title": "Testing Strategy Report", "open_for_days": 14,
        "instructions": "Propose unit, integration and acceptance testing for a web application.",
        "model": "Layered testing with tools, coverage targets and continuous integration.",
        "criteria": [
            ("Coverage of levels", "Unit, integration and acceptance", "unit,integration,acceptance", 10),
            ("Practicality", "Tools and automation", "automation,pipeline", 10),
        ],
    },
]

DECKS = [
    ("SQL Joins", [
        ("What does an inner join return?", "Only the rows that match in both tables."),
        ("What does a left join keep?", "Every row of the left table, with matches from the right."),
        ("What is a cross join?", "Every row of one table paired with every row of the other."),
    ]),
    ("Agile and Scrum", [
        ("Who orders the product backlog?", "The product owner."),
        ("What is a retrospective for?", "Improving how the team works."),
        ("What does Kanban limit?", "Work in progress."),
    ]),
]
