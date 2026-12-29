export interface CurriculumWeek {
  weekNo: number;
  title: string;
  topics: string;
}

export interface CurriculumLesson {
  videoNo: number;
  weekNo: number;
  dayLabel: string;
  title: string;
  durationMinutes: number;
  description: string;
}

export interface CurriculumAssignment {
  weekNo: number;
  lessonVideoNo: number;
  title: string;
  instructions: string;
  maxMarks: number;
}

export const BASIC_COMPUTER_WEEKS: CurriculumWeek[] = [
  {
    weekNo: 1,
    title: "Introduction to Computers",
    topics: [
      "Start: Welcome & how this course works (Video 0)",
      "Day 1: What is a computer (Videos 1–4)",
      "Day 2: Parts of a computer (Videos 5–8)",
      "Day 3: Hardware and software (Videos 9–11)",
      "Day 4: Types of computers (Videos 12–15)",
      "Day 5: Practice and Assignment 1 (Videos 16–17)",
      "Assignment 1 (5 marks) — Submit by Sunday, 12 midnight",
    ].join("\n"),
  },
  {
    weekNo: 2,
    title: "Introduction to Computers: Memory, Devices, Windows & Care",
    topics: [
      "Day 1: Memory and storage (Videos 18–22)",
      "Day 2: Input and output devices (Videos 23–25)",
      "Day 3: Windows (Videos 26–28)",
      "Day 4: Computer care (Videos 29–32)",
      "Day 5: Practice, Assignment 2 and Quiz 1 (Videos 33–34)",
      "Assignment 2 (5 marks) & Quiz 1: Introduction to Computers (10 questions, 5 marks)",
    ].join("\n"),
  },
  {
    weekNo: 3,
    title: "Computer Operations: Power, Mouse, Keyboard & Taskbar",
    topics: [
      "Day 1: Turning on, off and signing in (Videos 35–38)",
      "Day 2: The mouse (Videos 39–43)",
      "Day 3: The keyboard (Videos 44–48)",
      "Day 4: Desktop, taskbar and Start menu (Videos 49–52)",
      "Day 5: Practice and Assignment 3 (Videos 53–54)",
      "Assignment 3 (5 marks) — Submit by Sunday, 12 midnight",
    ].join("\n"),
  },
  {
    weekNo: 4,
    title: "Computer Operations: Windows, Settings & Software",
    topics: [
      "Day 1: Managing windows (Videos 55–58)",
      "Day 2: Settings (Videos 59–62)",
      "Day 3: Make the computer your own (Videos 63–65)",
      "Day 4: Installing and removing programs (Videos 66–69)",
      "Day 5: Practice and Assignment 4 (Videos 70–71)",
      "Assignment 4 (5 marks) — Submit by Sunday, 12 midnight",
    ].join("\n"),
  },
  {
    weekNo: 5,
    title: "Computer Operations: Internet, Devices, Shortcuts & Fixes",
    topics: [
      "Day 1: Getting online (Videos 72–74)",
      "Day 2: Connecting devices (Videos 75–78)",
      "Day 3: Time-saving shortcuts (Videos 79–83)",
      "Day 4: A frozen computer (Videos 84–86)",
      "Day 5: Practice, Assignment 5 and Quiz 2 (Videos 87–88)",
      "Assignment 5 (5 marks) & Quiz 2: Computer Operations (10 questions, 5 marks)",
    ].join("\n"),
  },
  {
    weekNo: 6,
    title: "Files and Folders Management: File Explorer & Saving",
    topics: [
      "Day 1: Files and folders (Videos 89–91)",
      "Day 2: File Explorer (Videos 92–96)",
      "Day 3: Making and naming folders (Videos 97–99)",
      "Day 4: Saving in the right place (Videos 100–102)",
      "Day 5: Practice and Assignment 6 (Videos 103–104)",
      "Assignment 6 (5 marks) — Submit by Sunday, 12 midnight",
    ].join("\n"),
  },
  {
    weekNo: 7,
    title: "Files and Folders Management: Copy, Select, Delete & Search",
    topics: [
      "Day 1: Copy, cut and paste (Videos 105–108)",
      "Day 2: Selecting many files at once (Videos 109–112)",
      "Day 3: Delete and restore (Videos 113–115)",
      "Day 4: Finding a lost file (Videos 116–119)",
      "Day 5: Practice and Assignment 7 (Videos 120–121)",
      "Assignment 7 (5 marks) — Messy Folder organization",
    ].join("\n"),
  },
  {
    weekNo: 8,
    title: "Files and Folders Management: File Types, USB, Zip & Backup",
    topics: [
      "Day 1: File types (Videos 122–126)",
      "Day 2: Working with USB (Videos 127–129)",
      "Day 3: Zip (Videos 130–132)",
      "Day 4: Backup (Videos 133–136)",
      "Day 5: Practice, Assignment 8 and Quiz 3 (Videos 137–138)",
      "Assignment 8 (5 marks) & Quiz 3: Files and Folders Management (10 questions, 5 marks)",
    ].join("\n"),
  },
  {
    weekNo: 9,
    title: "Basic Computer Skills: Notepad, Word, Excel & Printing",
    topics: [
      "Day 1: Notepad (Videos 139–141)",
      "Day 2: MS Word (Videos 142–146)",
      "Day 3: MS Excel (Videos 147–150)",
      "Day 4: Calculator and screenshots (Videos 151–154)",
      "Day 5: Practice and Assignment 9 (Videos 155–156)",
      "Assignment 9 (5 marks) — Leave application & Excel grocery list",
    ].join("\n"),
  },
  {
    weekNo: 10,
    title: "Basic Computer Skills: Browser, Passwords, Email & Downloads",
    topics: [
      "Day 1: The Internet Browser (Videos 157–161)",
      "Day 2: Passwords (Videos 162–164)",
      "Day 3: Email (Videos 165–168)",
      "Day 4: Downloads (Videos 169–171)",
      "Day 5: Practice and Assignment 10 (Videos 172–173)",
      "Assignment 10 (5 marks) — Download PDF & email as attachment",
    ].join("\n"),
  },
  {
    weekNo: 11,
    title: "Basic Computer Skills: Paint, Photos, Media & Virus Safety",
    topics: [
      "Day 1: Paint (Videos 174–177)",
      "Day 2: Photos (Videos 178–180)",
      "Day 3: Music and videos (Videos 181–183)",
      "Day 4: Staying safe from viruses (Videos 184–187)",
      "Day 5: Practice, Assignment 11 and Quiz 4 (Videos 188–189)",
      "Assignment 11 (5 marks) & Quiz 4: Basic Computer Skills (10 questions, 5 marks)",
    ].join("\n"),
  },
  {
    weekNo: 12,
    title: "Final Project: Mera Computer Portfolio",
    topics: [
      "Day 1: Final project plan (Videos 190–191)",
      "Day 2: Making the documents (Videos 192–194)",
      "Day 3: Pictures and printing (Videos 195–196)",
      "Day 4: Check and backup (Videos 197–198)",
      "Day 5: Final submission (Videos 199–201)",
      "Final Project: Mera Computer Portfolio (25 marks) & Course Certificate",
    ].join("\n"),
  },
];

export const BASIC_COMPUTER_LESSONS: CurriculumLesson[] = [
  // ---- WEEK 1: Introduction to Computers (Videos 0–17, 18 videos, 79 min) ----
  {
    videoNo: 0,
    weekNo: 1,
    dayLabel: "Start",
    title: "Video 0: Welcome: how this course works",
    durationMinutes: 4,
    description:
      "Meet your instructor Zain Muqarrab and learn the four parts, weekly routine, notes, assignments, quizzes, and certificate requirements.\nStudent task: Join the WhatsApp group and write your name below this video on the LMS.",
  },
  {
    videoNo: 1,
    weekNo: 1,
    dayLabel: "Day 1: What is a computer",
    title: "Video 1: What is a computer: a simple introduction",
    durationMinutes: 4,
    description:
      "Understand what a computer is as an electronic machine, where the word compute comes from, and everyday examples like phones and ATMs.\nStudent task: Write in your notebook: which computer-like machines did you see or use today?",
  },
  {
    videoNo: 2,
    weekNo: 1,
    dayLabel: "Day 1: What is a computer",
    title: "Video 2: Input, Process, Output and Storage",
    durationMinutes: 5,
    description:
      "Learn the four core stages of how a computer works using Calculator and everyday examples.\nStudent task: Describe sending a WhatsApp message with these four words: what is the input, the process, the output and the storage?",
  },
  {
    videoNo: 3,
    weekNo: 1,
    dayLabel: "Day 1: What is a computer",
    title: "Video 3: A computer's strengths and weakness",
    durationMinutes: 4,
    description:
      "Explore a computer's speed, endurance, accuracy, and memory, and why it still cannot think for itself.\nStudent task: Write 3 strengths and 1 weakness of a computer in your own words.",
  },
  {
    videoNo: 4,
    weekNo: 1,
    dayLabel: "Day 1: What is a computer",
    title: "Video 4: Where computers are used",
    durationMinutes: 5,
    description:
      "See how computers are used in schools, banks, hospitals, shops, offices, and homes, and why learning them matters.\nStudent task: Write in your notebook 10 places where you have seen a computer or a computer-like machine. You will use this list in Friday's assignment.",
  },
  {
    videoNo: 5,
    weekNo: 1,
    dayLabel: "Day 2: Parts of a computer",
    title: "Video 5: Monitor: the computer's screen",
    durationMinutes: 4,
    description:
      "Learn how the monitor displays output, where its power button and cables are, and how screen sizes are measured.\nStudent task: Find the power button on your computer's monitor.",
  },
  {
    videoNo: 6,
    weekNo: 1,
    dayLabel: "Day 2: Parts of a computer",
    title: "Video 6: CPU: the computer's brain",
    durationMinutes: 5,
    description:
      "Discover the system unit (CPU), front power button and USB ports, rear cable sockets, and cooling care tips.\nStudent task: Find the power button and USB ports on the front of your CPU. On a laptop, look for the USB ports on the side.",
  },
  {
    videoNo: 7,
    weekNo: 1,
    dayLabel: "Day 2: Parts of a computer",
    title: "Video 7: Keyboard and mouse",
    durationMinutes: 5,
    description:
      "Get introduced to the keyboard, mouse buttons, scroll wheel, wireless setups, and laptop touchpads.\nStudent task: Hold the mouse and find the left button, the right button and the scroll wheel.",
  },
  {
    videoNo: 8,
    weekNo: 1,
    dayLabel: "Day 2: Parts of a computer",
    title: "Video 8: Printer, speaker, webcam and laptop parts",
    durationMinutes: 5,
    description:
      "Identify extra input and output devices, see how all parts fit into a laptop with a battery, and take a 4-picture quiz.\nStudent task: Draw a computer in your notebook, or take a photo of your computer, and label all its parts. You will use it in Friday's assignment.",
  },
  {
    videoNo: 9,
    weekNo: 1,
    dayLabel: "Day 3: Hardware and software",
    title: "Video 9: What is hardware",
    durationMinutes: 4,
    description:
      "Learn what hardware is—both external and internal parts you can touch—and how hardware issues are repaired.\nStudent task: Write 5 hardware items from the computer or mobile phone at your home.",
  },
  {
    videoNo: 10,
    weekNo: 1,
    dayLabel: "Day 3: Hardware and software",
    title: "Video 10: What is software",
    durationMinutes: 4,
    description:
      "Understand software as instructions and programs that run on hardware, using a book analogy.\nStudent task: Write the names of 5 apps on your mobile phone. These are all software.",
  },
  {
    videoNo: 11,
    weekNo: 1,
    dayLabel: "Day 3: Hardware and software",
    title: "Video 11: Operating system and apps",
    durationMinutes: 5,
    description:
      "Compare operating systems (Windows, Android, iOS) with application software and practice with an 8-item game.\nStudent task: Make two columns in your notebook: Hardware and Software. Write 5 items in each column.",
  },
  {
    videoNo: 12,
    weekNo: 1,
    dayLabel: "Day 4: Types of computers",
    title: "Video 12: Desktop computer",
    durationMinutes: 4,
    description:
      "Learn the parts, advantages, and limitations of desktop computers and where they fit best.\nStudent task: Write: is there a desktop at your home or workplace? What is it used for?",
  },
  {
    videoNo: 13,
    weekNo: 1,
    dayLabel: "Day 4: Types of computers",
    title: "Video 13: Laptop",
    durationMinutes: 4,
    description:
      "Explore all-in-one portable laptops with built-in batteries, plus their pros and cons.\nStudent task: If you have a laptop, check its battery percentage in the corner of the taskbar.",
  },
  {
    videoNo: 14,
    weekNo: 1,
    dayLabel: "Day 4: Types of computers",
    title: "Video 14: Tablet and smartphone",
    durationMinutes: 4,
    description:
      "Compare touch-screen tablets and smartphones with desktops and laptops for study and office tasks.\nStudent task: Write 3 things you do on your mobile phone, and one task that feels hard on a mobile phone.",
  },
  {
    videoNo: 15,
    weekNo: 1,
    dayLabel: "Day 4: Types of computers",
    title: "Video 15: Which computer for which task",
    durationMinutes: 4,
    description:
      "Review a side-by-side comparison of desktop, laptop, tablet, and smartphone to pick the right device for your work.\nStudent task: Count all the computers at home, mobile phones too, and write what each one is used for.",
  },
  {
    videoNo: 16,
    weekNo: 1,
    dayLabel: "Day 5: Practice and Assignment 1",
    title: "Video 16: Week 1 revision",
    durationMinutes: 4,
    description:
      "Test your memory of Week 1 concepts with 8 quick revision questions and explained answers.\nStudent task: Watch the videos again for the questions you got wrong.",
  },
  {
    videoNo: 17,
    weekNo: 1,
    dayLabel: "Day 5: Practice and Assignment 1",
    title: "Video 17: Assignment 1 and uploading on the LMS",
    durationMinutes: 5,
    description:
      "Step-by-step walkthrough of Assignment 1 parts and how to upload clear photos on lms.thecenturyacademy.com.\nStudent task: Upload Assignment 1 on the LMS by Sunday, 12 midnight.",
  },

  // ---- WEEK 2: Introduction to Computers (Videos 18–34, 17 videos, 66 min) ----
  {
    videoNo: 18,
    weekNo: 2,
    dayLabel: "Day 1: Memory and storage",
    title: "Video 18: RAM: the computer's work desk",
    durationMinutes: 4,
    description:
      "Understand RAM as temporary working memory, why unsaved work disappears when power goes, and common sizes (4, 8, 16 GB).\nStudent task: In your notebook, explain RAM in your own words, with one example.",
  },
  {
    videoNo: 19,
    weekNo: 2,
    dayLabel: "Day 1: Memory and storage",
    title: "Video 19: Hard disk and SSD: the computer's cupboard",
    durationMinutes: 4,
    description:
      "See how hard disks and fast SSDs keep files safe permanently after shutdown.\nStudent task: Write the difference between RAM and a hard disk in one line.",
  },
  {
    videoNo: 20,
    weekNo: 2,
    dayLabel: "Day 1: Memory and storage",
    title: "Video 20: USB drive and memory card",
    durationMinutes: 3,
    description:
      "Learn how portable USB drives and memory cards store files without power and why backups matter.\nStudent task: Find a USB drive or memory card at home and write the size printed on it in your notebook.",
  },
  {
    videoNo: 21,
    weekNo: 2,
    dayLabel: "Day 1: Memory and storage",
    title: "Video 21: KB, MB, GB and TB: measuring data",
    durationMinutes: 5,
    description:
      "Understand bytes, KB, MB, GB, and TB so you can estimate how many photos or videos fit in storage.\nStudent task: Work it out: how many 3 MB photos fit in 1 GB? (Answer: about 300)",
  },
  {
    videoNo: 22,
    weekNo: 2,
    dayLabel: "Day 1: Memory and storage",
    title: "Video 22: How to check your computer's storage",
    durationMinutes: 4,
    description:
      "Check used and free drive space in File Explorer (Windows + E > This PC) and on mobile Settings.\nStudent task: Write down the total and free storage of your computer or mobile.",
  },
  {
    videoNo: 23,
    weekNo: 2,
    dayLabel: "Day 2: Input and output devices",
    title: "Video 23: Input devices: talking to the computer",
    durationMinutes: 5,
    description:
      "Review how keyboard, mouse, mic, webcam, scanner, and touch screens send data into a computer.\nStudent task: Write down 5 input devices.",
  },
  {
    videoNo: 24,
    weekNo: 2,
    dayLabel: "Day 2: Input and output devices",
    title: "Video 24: Output devices: the computer's answer",
    durationMinutes: 4,
    description:
      "Learn how monitors, speakers, headphones, printers, and projectors deliver results back to us.\nStudent task: Write down 5 output devices.",
  },
  {
    videoNo: 25,
    weekNo: 2,
    dayLabel: "Day 2: Input and output devices",
    title: "Video 25: Devices that do both, and a game",
    durationMinutes: 4,
    description:
      "Identify dual input/output devices such as touch screens, USB drives, and headsets with mics.\nStudent task: Write down 3 devices that are both input and output.",
  },
  {
    videoNo: 26,
    weekNo: 2,
    dayLabel: "Day 3: Windows",
    title: "Video 26: What an operating system does",
    durationMinutes: 4,
    description:
      "See how the OS manages programs, files, hardware devices, and basic security.\nStudent task: Write down 4 jobs of an operating system in your notebook.",
  },
  {
    videoNo: 27,
    weekNo: 2,
    dayLabel: "Day 3: Windows",
    title: "Video 27: Windows 10 and 11, and checking your version",
    durationMinutes: 4,
    description:
      "Compare Windows 10 and 11 and check Edition and Installed RAM via Settings > System > About.\nStudent task: Write down your computer's Windows version and RAM.",
  },
  {
    videoNo: 28,
    weekNo: 2,
    dayLabel: "Day 3: Windows",
    title: "Video 28: Other operating systems",
    durationMinutes: 3,
    description:
      "Get a quick overview of Android, iOS, macOS, and Linux, and why Windows is standard for offices.\nStudent task: Write down which operating system your mobile has: Android or iOS.",
  },
  {
    videoNo: 29,
    weekNo: 2,
    dayLabel: "Day 4: Computer care",
    title: "Video 29: Dust and cleaning",
    durationMinutes: 4,
    description:
      "Learn safe outside cleaning habits, covering after use, and annual professional CPU cleaning.\nStudent task: Today, clean the outside of your computer or laptop, with it switched off.",
  },
  {
    videoNo: 30,
    weekNo: 2,
    dayLabel: "Day 4: Computer care",
    title: "Video 30: Protecting from heat",
    durationMinutes: 3,
    description:
      "Keep cooling vents open, avoid beds and pillows for laptops, and stay away from direct heat or sunlight.\nStudent task: Check where your computer is placed and whether its air vents are open. Write it in your notebook.",
  },
  {
    videoNo: 31,
    weekNo: 2,
    dayLabel: "Day 4: Computer care",
    title: "Video 31: Power, UPS and load shedding",
    durationMinutes: 4,
    description:
      "Protect files and Windows during sudden power cuts using a UPS, stabilizer, and safe shutdown habits.\nStudent task: Write down whether your computer has a UPS or stabilizer, and what you will do before load shedding.",
  },
  {
    videoNo: 32,
    weekNo: 2,
    dayLabel: "Day 4: Computer care",
    title: "Video 32: Food, drinks and screen cleaning",
    durationMinutes: 3,
    description:
      "Prevent liquid spills, know emergency steps if something spills, and clean screens gently with a dry cloth.\nStudent task: Make a 6-point care checklist for your home computer.",
  },
  {
    videoNo: 33,
    weekNo: 2,
    dayLabel: "Day 5: Practice, Assignment 2 and Quiz 1",
    title: "Video 33: Week 2 revision",
    durationMinutes: 4,
    description:
      "Review RAM, storage, USB, GB, devices, Windows, UPS, and care with 10 rapid revision questions.\nStudent task: Watch the videos again for any questions you got wrong.",
  },
  {
    videoNo: 34,
    weekNo: 2,
    dayLabel: "Day 5: Practice, Assignment 2 and Quiz 1",
    title: "Video 34: Assignment 2 and Quiz 1",
    durationMinutes: 4,
    description:
      "Guide for completing your 'My computer' sheet (Assignment 2) and taking timed Quiz 1 on Module 1.\nStudent task: Complete Assignment 2 and Quiz 1 by Sunday night.",
  },

  // ---- WEEK 3: Computer Operations (Videos 35–54, 20 videos, 78 min) ----
  {
    videoNo: 35,
    weekNo: 3,
    dayLabel: "Day 1: Turning on, off and signing in",
    title: "Video 35: Turning on the computer and signing in",
    durationMinutes: 4,
    description:
      "Power on UPS, CPU, and monitor in the correct order and sign in with your PIN or password.\nStudent task: Turn on your computer and sign in.",
  },
  {
    videoNo: 36,
    weekNo: 3,
    dayLabel: "Day 1: Turning on, off and signing in",
    title: "Video 36: Lock and Sleep",
    durationMinutes: 3,
    description:
      "Secure your screen quickly with Windows + L and save power during short breaks with Sleep mode.\nStudent task: Lock the computer with Windows key + L and open it again with your PIN. Then try Sleep once.",
  },
  {
    videoNo: 37,
    weekNo: 3,
    dayLabel: "Day 1: Turning on, off and signing in",
    title: "Video 37: Restart: when and why",
    durationMinutes: 3,
    description:
      "Learn how restarting clears RAM to fix sluggish or stuck apps and when not to interrupt updates.\nStudent task: Save your open files, then restart the computer once with Start > Power > Restart.",
  },
  {
    videoNo: 38,
    weekNo: 3,
    dayLabel: "Day 1: Turning on, off and signing in",
    title: "Video 38: The right way to shut down",
    durationMinutes: 4,
    description:
      "Save files, close apps, shut down via Start > Power, and turn off peripherals safely without pulling the plug.\nStudent task: Turn on and shut down the computer the right way three times.",
  },
  {
    videoNo: 39,
    weekNo: 3,
    dayLabel: "Day 2: The mouse",
    title: "Video 39: Holding the mouse and moving the cursor",
    durationMinutes: 3,
    description:
      "Hold the mouse comfortably with relaxed wrist posture and guide the pointer across the screen.\nStudent task: Move the cursor to all four corners of the screen. When the mouse reaches the edge of the desk, lift it and put it back in the middle.",
  },
  {
    videoNo: 40,
    weekNo: 3,
    dayLabel: "Day 2: The mouse",
    title: "Video 40: Click and double-click",
    durationMinutes: 4,
    description:
      "Know the difference between single left-click (select), double-click (open), and closing windows with X.\nStudent task: Open This PC or the Recycle Bin on the desktop with a double-click, then close it.",
  },
  {
    videoNo: 41,
    weekNo: 3,
    dayLabel: "Day 2: The mouse",
    title: "Video 41: Right-click and the menu",
    durationMinutes: 4,
    description:
      "Use right-click context menus on the desktop and items, and dismiss them cleanly with Esc.\nStudent task: Right-click on the desktop and on the Recycle Bin to see the menu, then close it with Esc.",
  },
  {
    videoNo: 42,
    weekNo: 3,
    dayLabel: "Day 2: The mouse",
    title: "Video 42: Drag and drop",
    durationMinutes: 4,
    description:
      "Move items smoothly with drag and drop while avoiding accidental drops into the Recycle Bin.\nStudent task: Drag the desktop icons into one straight line.",
  },
  {
    videoNo: 43,
    weekNo: 3,
    dayLabel: "Day 2: The mouse",
    title: "Video 43: Scroll wheel and laptop touchpad",
    durationMinutes: 4,
    description:
      "Scroll long pages using the mouse wheel or two-finger touchpad gestures and tap-to-click settings.\nStudent task: Open a long page in Settings and scroll down and up with the scroll wheel or two fingers.",
  },
  {
    videoNo: 44,
    weekNo: 3,
    dayLabel: "Day 3: The keyboard",
    title: "Video 44: The keyboard map",
    durationMinutes: 4,
    description:
      "Get comfortable with QWERTY letters, numbers, F keys, arrows, number pad, and bottom modifier row.\nStudent task: Find Esc, F1, the arrow keys, the Space bar and the Windows key on your keyboard and put a finger on each.",
  },
  {
    videoNo: 45,
    weekNo: 3,
    dayLabel: "Day 3: The keyboard",
    title: "Video 45: Letters, Space, Enter, Backspace and Delete",
    durationMinutes: 5,
    description:
      "Practice basic typing in Notepad and learn how Backspace and Delete erase characters on either side of the cursor.\nStudent task: Type your name and city in Notepad, then erase one letter with Backspace.",
  },
  {
    videoNo: 46,
    weekNo: 3,
    dayLabel: "Day 3: The keyboard",
    title: "Video 46: Shift and Caps Lock: capital letters",
    durationMinutes: 4,
    description:
      "Type single capitals and symbols like @ using Shift, manage Caps Lock safely, and avoid password errors.\nStudent task: Type your name and an email-style address with @.",
  },
  {
    videoNo: 47,
    weekNo: 3,
    dayLabel: "Day 3: The keyboard",
    title: "Video 47: Tab, Esc, arrow keys and number pad",
    durationMinutes: 4,
    description:
      "Navigate text and forms with arrows, Tab, Esc, and fast numeric entry using Num Lock.\nStudent task: Type three lines in Notepad and use only the arrow keys to move the cursor to the start of each line.",
  },
  {
    videoNo: 48,
    weekNo: 3,
    dayLabel: "Day 3: The keyboard",
    title: "Video 48: Ctrl, Alt, the Windows key and F keys",
    durationMinutes: 4,
    description:
      "See how modifier keys, Windows key, F1/F5/F11, and laptop Fn keys speed up daily work.\nStudent task: Press the Windows key to open the Start menu, then close it with Esc.",
  },
  {
    videoNo: 49,
    weekNo: 3,
    dayLabel: "Day 4: Desktop, taskbar and Start menu",
    title: "Video 49: The desktop and icons",
    durationMinutes: 4,
    description:
      "Understand wallpapers, program icons, shortcut arrows, and how deleted items go to the Recycle Bin first.\nStudent task: Right-click the desktop > View, try Large icons and Small icons, then go back to Medium icons.",
  },
  {
    videoNo: 50,
    weekNo: 3,
    dayLabel: "Day 4: Desktop, taskbar and Start menu",
    title: "Video 50: Every part of the taskbar",
    durationMinutes: 5,
    description:
      "Explore Start, search, pinned apps, open indicators, and the system tray (time, Wi-Fi, sound, battery).\nStudent task: Find the time, Wi-Fi and sound icons in the right corner of the taskbar, and click the sound icon to turn the volume up and down.",
  },
  {
    videoNo: 51,
    weekNo: 3,
    dayLabel: "Day 4: Desktop, taskbar and Start menu",
    title: "Video 51: Start menu and search",
    durationMinutes: 4,
    description:
      "Find and launch any app in seconds using Start menu search in Windows 10 and 11.\nStudent task: Use search in the Start menu to open Calculator, Paint and Notepad.",
  },
  {
    videoNo: 52,
    weekNo: 3,
    dayLabel: "Day 4: Desktop, taskbar and Start menu",
    title: "Video 52: Pinning an app to the taskbar",
    durationMinutes: 3,
    description:
      "Pin daily apps for one-click access, reorder taskbar icons, and unpin without uninstalling.\nStudent task: Pin 3 apps to the taskbar: Calculator, Notepad, Edge.",
  },
  {
    videoNo: 53,
    weekNo: 3,
    dayLabel: "Day 5: Practice and Assignment 3",
    title: "Video 53: Practice: opening and closing five programs",
    durationMinutes: 5,
    description:
      "Speed drill opening and closing Notepad, Calculator, Paint, File Explorer, and Microsoft Edge.\nStudent task: Open and close all five programs and time yourself. Write your fastest time in your notebook.",
  },
  {
    videoNo: 54,
    weekNo: 3,
    dayLabel: "Day 5: Practice and Assignment 3",
    title: "Video 54: Assignment 3",
    durationMinutes: 3,
    description:
      "Instructions for submitting mobile photos of all five programs open on the taskbar and your Notepad typing.\nStudent task: Submit Assignment 3 by Sunday night.",
  },

  // ---- WEEK 4: Computer Operations (Videos 55–71, 17 videos, 66 min) ----
  {
    videoNo: 55,
    weekNo: 4,
    dayLabel: "Day 1: Managing windows",
    title: "Video 55: Parts of a window and the three buttons",
    durationMinutes: 4,
    description:
      "Learn the title bar and Minimise, Maximise/Restore, and Close controls on every program window.\nStudent task: Open Notepad. First Minimise it and bring it back from the taskbar. Then Maximise, Restore, and finally Close it.",
  },
  {
    videoNo: 56,
    weekNo: 4,
    dayLabel: "Day 1: Managing windows",
    title: "Video 56: Moving and resizing a window",
    durationMinutes: 4,
    description:
      "Drag title bars to reposition windows and pull edges or corners to resize them neatly.\nStudent task: Open Notepad and Calculator. Drag the two windows to different corners of the screen, then make Notepad smaller and bigger.",
  },
  {
    videoNo: 57,
    weekNo: 4,
    dayLabel: "Day 1: Managing windows",
    title: "Video 57: Two windows side by side (Snap)",
    durationMinutes: 4,
    description:
      "Use Snap dragging, Windows + Arrow keys, or Windows 11 Snap layouts (Win + Z) for multitasking.\nStudent task: Put Notepad and Calculator side by side.",
  },
  {
    videoNo: 58,
    weekNo: 4,
    dayLabel: "Day 1: Managing windows",
    title: "Video 58: Switching between programs (Alt + Tab)",
    durationMinutes: 3,
    description:
      "Jump rapidly between open apps with Alt + Tab, Task View (Win + Tab), and show desktop (Win + D).\nStudent task: Open five programs. Use Alt + Tab to go to each one, then press Windows key + D to see the desktop.",
  },
  {
    videoNo: 59,
    weekNo: 4,
    dayLabel: "Day 2: Settings",
    title: "Video 59: Opening and exploring Settings",
    durationMinutes: 3,
    description:
      "Open Windows Settings (Win + I), compare Windows 10 and 11 layouts, and use the search box safely.\nStudent task: Open Settings and write the names of all the sections on the left in your notebook.",
  },
  {
    videoNo: 60,
    weekNo: 4,
    dayLabel: "Day 2: Settings",
    title: "Video 60: Date, time and time zone",
    durationMinutes: 4,
    description:
      "Keep automatic time enabled and select (UTC+05:00) Islamabad, Karachi so websites and file dates stay accurate.\nStudent task: Check your time zone.",
  },
  {
    videoNo: 61,
    weekNo: 4,
    dayLabel: "Day 2: Settings",
    title: "Video 61: Language and keyboard",
    durationMinutes: 4,
    description:
      "Add the Urdu keyboard in Windows Settings and switch quickly between ENG and URD with Win + Space.\nStudent task: Add the Urdu keyboard, switch between ENG and URD with Windows key + Space, then go back to ENG.",
  },
  {
    videoNo: 62,
    weekNo: 4,
    dayLabel: "Day 2: Settings",
    title: "Video 62: Sound settings",
    durationMinutes: 4,
    description:
      "Adjust taskbar volume, unmute, pick the right Output device, and use Volume mixer for per-app levels.\nStudent task: Set the volume to 50 and check it.",
  },
  {
    videoNo: 63,
    weekNo: 4,
    dayLabel: "Day 3: Make the computer your own",
    title: "Video 63: Wallpaper and theme",
    durationMinutes: 4,
    description:
      "Personalize desktop backgrounds, slideshows, themes, and your lock screen image.\nStudent task: Set a wallpaper you like.",
  },
  {
    videoNo: 64,
    weekNo: 4,
    dayLabel: "Day 3: Make the computer your own",
    title: "Video 64: Light and dark mode, colors",
    durationMinutes: 3,
    description:
      "Switch between Light and Dark mode, set accent colors, and reduce eye strain with Night light.\nStudent task: Try Dark mode, then keep the one you like. Turn on Night light once to see it.",
  },
  {
    videoNo: 65,
    weekNo: 4,
    dayLabel: "Day 3: Make the computer your own",
    title: "Video 65: Desktop icon size and order",
    durationMinutes: 4,
    description:
      "Resize desktop icons, sort by name or date, auto-arrange, and restore This PC or Recycle Bin icons.\nStudent task: Arrange the icons on your desktop neatly.",
  },
  {
    videoNo: 66,
    weekNo: 4,
    dayLabel: "Day 4: Installing and removing programs",
    title: "Video 66: Where to get software",
    durationMinutes: 4,
    description:
      "Stay safe by downloading only from Microsoft Store or official vendor websites and avoiding cracked installers.\nStudent task: Write in your notebook: two safe places to get software, and two things to avoid.",
  },
  {
    videoNo: 67,
    weekNo: 4,
    dayLabel: "Day 4: Installing and removing programs",
    title: "Video 67: Installing an app from Microsoft Store",
    durationMinutes: 4,
    description:
      "Search Microsoft Store, verify the publisher name, distinguish free vs paid apps, and install VLC safely.\nStudent task: Install VLC from Microsoft Store.",
  },
  {
    videoNo: 68,
    weekNo: 4,
    dayLabel: "Day 4: Installing and removing programs",
    title: "Video 68: Installing a program from a website",
    durationMinutes: 5,
    description:
      "Skip sponsored ads, download official .exe/.msi setups, verify prompts, and untick extra offers.\nStudent task: Write all the steps of installing from a website in order in your notebook. If a program you need at home is not in the Store, install it from the official website with an elder watching.",
  },
  {
    videoNo: 69,
    weekNo: 4,
    dayLabel: "Day 4: Installing and removing programs",
    title: "Video 69: Uninstalling a program",
    durationMinutes: 4,
    description:
      "Properly remove unwanted programs through Settings > Apps instead of deleting desktop shortcuts.\nStudent task: Practise uninstalling an app you installed for practice (keep VLC, you will need it in Week 11).",
  },
  {
    videoNo: 70,
    weekNo: 4,
    dayLabel: "Day 5: Practice and Assignment 4",
    title: "Video 70: Practice: a clean desktop for daily work",
    durationMinutes: 5,
    description:
      "Declutter shortcuts, arrange icons, pin your 5 daily apps, check clock/sound, and set a calm wallpaper.\nStudent task: Do all the steps from today's video on your computer. When you finish, take a photo of your desktop; you will need it for the assignment.",
  },
  {
    videoNo: 71,
    weekNo: 4,
    dayLabel: "Day 5: Practice and Assignment 4",
    title: "Video 71: Assignment 4",
    durationMinutes: 3,
    description:
      "How to submit your clean desktop photo and list of 5 pinned apps with reasons.\nStudent task: Submit Assignment 4 by Sunday night.",
  },

  // ---- WEEK 5: Computer Operations (Videos 72–88, 17 videos, 65 min) ----
  {
    videoNo: 72,
    weekNo: 5,
    dayLabel: "Day 1: Getting online",
    title: "Video 72: Connecting to Wi-Fi",
    durationMinutes: 4,
    description:
      "Connect wirelessly to your router from the taskbar Wi-Fi icon using the network name and password.\nStudent task: Connect to Wi-Fi and open a website.",
  },
  {
    videoNo: 73,
    weekNo: 5,
    dayLabel: "Day 1: Getting online",
    title: "Video 73: Internet from a mobile hotspot",
    durationMinutes: 4,
    description:
      "Share mobile data safely using a phone hotspot and manage data usage by avoiding large downloads.\nStudent task: Find your phone's hotspot name and password and write them in your notebook.",
  },
  {
    videoNo: 74,
    weekNo: 5,
    dayLabel: "Day 1: Getting online",
    title: "Video 74: Internet not working: what to do",
    durationMinutes: 4,
    description:
      "Follow 5 troubleshooting steps in order—from Airplane mode and router reboot to forgetting the network and restarting.\nStudent task: Write the five steps to fix the internet in your notebook, in order.",
  },
  {
    videoNo: 75,
    weekNo: 5,
    dayLabel: "Day 2: Connecting devices",
    title: "Video 75: USB ports and plugging in a USB drive",
    durationMinutes: 4,
    description:
      "Spot front, back, and fast blue USB 3 ports, plug drives gently, and locate them in This PC.\nStudent task: Plug in a USB drive and check its name and free space in This PC.",
  },
  {
    videoNo: 76,
    weekNo: 5,
    dayLabel: "Day 2: Connecting devices",
    title: "Video 76: Safely ejecting a USB drive",
    durationMinutes: 3,
    description:
      "Prevent file corruption by waiting for copies to finish and ejecting drives before unplugging.\nStudent task: Plug in a USB drive and eject it once from File Explorer and once from the taskbar.",
  },
  {
    videoNo: 77,
    weekNo: 5,
    dayLabel: "Day 2: Connecting devices",
    title: "Video 77: Headphones and Bluetooth",
    durationMinutes: 4,
    description:
      "Connect wired or wireless Bluetooth headphones and verify the right Sound Output device.\nStudent task: Connect your headphones, play a song or a video and check the sound.",
  },
  {
    videoNo: 78,
    weekNo: 5,
    dayLabel: "Day 2: Connecting devices",
    title: "Video 78: Connecting a printer and printing a test page",
    durationMinutes: 5,
    description:
      "Add USB or Wi-Fi printers in Settings, print a test page, and learn about Microsoft Print to PDF.\nStudent task: If you have a printer, print a test page. If not, open Printers & scanners and see which names are already there.",
  },
  {
    videoNo: 79,
    weekNo: 5,
    dayLabel: "Day 3: Time-saving shortcuts",
    title: "Video 79: Shortcuts for copy, cut and paste",
    durationMinutes: 4,
    description:
      "Master Ctrl + C, Ctrl + X, and Ctrl + V for both text and files.\nStudent task: Copy a line in Notepad and paste it five times.",
  },
  {
    videoNo: 80,
    weekNo: 5,
    dayLabel: "Day 3: Time-saving shortcuts",
    title: "Video 80: Undo, redo, select all and save",
    durationMinutes: 4,
    description:
      "Recover from mistakes fast with Ctrl + Z, redo with Ctrl + Y, select all (Ctrl + A), and save (Ctrl + S).\nStudent task: Type something in Notepad, select it with Ctrl + A, delete it, bring it back with Ctrl + Z, and save with Ctrl + S.",
  },
  {
    videoNo: 81,
    weekNo: 5,
    dayLabel: "Day 3: Time-saving shortcuts",
    title: "Video 81: Print and Find",
    durationMinutes: 3,
    description:
      "Search long pages instantly with Ctrl + F and open the Print dialog with Ctrl + P.\nStudent task: Use Ctrl + F on a long web page to find a word and see how many times it appears.",
  },
  {
    videoNo: 82,
    weekNo: 5,
    dayLabel: "Day 3: Time-saving shortcuts",
    title: "Video 82: Windows key shortcuts",
    durationMinutes: 4,
    description:
      "Use Win + D (desktop), Win + E (File Explorer), Win + L (Lock), and Win + I (Settings) effortlessly.\nStudent task: Use each of the four Windows key shortcuts three times.",
  },
  {
    videoNo: 83,
    weekNo: 5,
    dayLabel: "Day 3: Time-saving shortcuts",
    title: "Video 83: Alt + Tab and Alt + F4",
    durationMinutes: 3,
    description:
      "Switch and close open programs using only the keyboard with Alt + Tab and Alt + F4.\nStudent task: Write 10 shortcuts in your notebook and use each one three times.",
  },
  {
    videoNo: 84,
    weekNo: 5,
    dayLabel: "Day 4: A frozen computer",
    title: "Video 84: Not responding: what to do first",
    durationMinutes: 3,
    description:
      "Stay calm when an app freezes: wait 30–60 seconds without repeated clicks before forcing it closed.\nStudent task: Write in your notebook the first three things to do when a program freezes.",
  },
  {
    videoNo: 85,
    weekNo: 5,
    dayLabel: "Day 4: A frozen computer",
    title: "Video 85: Closing a program with Task Manager",
    durationMinutes: 4,
    description:
      "Open Task Manager (Ctrl + Shift + Esc) and safely end a stuck app without touching Background processes.\nStudent task: Open Task Manager and see which programs are running.",
  },
  {
    videoNo: 86,
    weekNo: 5,
    dayLabel: "Day 4: A frozen computer",
    title: "Video 86: The Ctrl + S habit",
    durationMinutes: 3,
    description:
      "Protect work from power cuts and crashes by naming files early and pressing Ctrl + S every few minutes.\nStudent task: Whatever you write today, name and save it at the start, and press Ctrl + S every five minutes.",
  },
  {
    videoNo: 87,
    weekNo: 5,
    dayLabel: "Day 5: Practice, Assignment 5 and Quiz 2",
    title: "Video 87: Practice: 5 common problems and their fixes",
    durationMinutes: 6,
    description:
      "Recap simple fixes for no sound, no internet, wrong clock, frozen programs, and undetected USB drives.\nStudent task: Write the fix for each problem in your notebook. You will use it in Assignment 5.",
  },
  {
    videoNo: 88,
    weekNo: 5,
    dayLabel: "Day 5: Practice, Assignment 5 and Quiz 2",
    title: "Video 88: Assignment 5 and Quiz 2",
    durationMinutes: 3,
    description:
      "Prepare your 3-column troubleshooting table (Assignment 5) and take timed Quiz 2 covering Module 2.\nStudent task: Complete Assignment 5 and Quiz 2 by Sunday night.",
  },

  // ---- WEEK 6: Files and Folders Management (Videos 89–104, 16 videos, 62 min) ----
  {
    videoNo: 89,
    weekNo: 6,
    dayLabel: "Day 1: Files and folders",
    title: "Video 89: What is a file?",
    durationMinutes: 4,
    description:
      "Understand files as named items stored on the computer—documents, photos, audio, and videos—and read their icons.\nStudent task: Find three types of files on your computer or phone: a document, a photo, and a song or video. Write their names in your notebook.",
  },
  {
    videoNo: 90,
    weekNo: 6,
    dayLabel: "Day 1: Files and folders",
    title: "Video 90: What is a folder?",
    durationMinutes: 4,
    description:
      "Learn how yellow folders and subfolders work like a cupboard to keep files neatly organized.\nStudent task: In your notebook, draw a plan of a 'Ghar' (Home) folder: which 3 folders go inside it, and what you will keep in each one.",
  },
  {
    videoNo: 91,
    weekNo: 6,
    dayLabel: "Day 1: Files and folders",
    title: "Video 91: Drives: C and D",
    durationMinutes: 4,
    description:
      "Know why C: holds Windows and programs (never delete system files) and store your work in Documents or D:.\nStudent task: In your notebook, make a plan of your computer's 'cupboard': which folders you need.",
  },
  {
    videoNo: 92,
    weekNo: 6,
    dayLabel: "Day 2: File Explorer",
    title: "Video 92: Opening File Explorer and its parts",
    durationMinutes: 5,
    description:
      "Open File Explorer three ways and identify the navigation pane, file area, address bar, search box, and Home.\nStudent task: Open File Explorer three ways: Windows key + E, the yellow folder on the taskbar, and a search in Start. Then write the names of its four parts in your notebook.",
  },
  {
    videoNo: 93,
    weekNo: 6,
    dayLabel: "Day 2: File Explorer",
    title: "Video 93: Documents, Downloads, Pictures and Desktop",
    durationMinutes: 4,
    description:
      "Understand the purpose of each default Windows user folder and keep the Desktop uncluttered.\nStudent task: Open the Documents, Downloads, Pictures, Videos and Desktop folders. Count the items in each one and write the numbers in your notebook.",
  },
  {
    videoNo: 94,
    weekNo: 6,
    dayLabel: "Day 2: File Explorer",
    title: "Video 94: Address bar, Back and Up",
    durationMinutes: 3,
    description:
      "Navigate confidently between nested folders using the address bar, Back (Alt + Left), and Up buttons.\nStudent task: Go into a folder in Pictures or Documents. Then come back in all three ways: Back, Up and the address bar.",
  },
  {
    videoNo: 95,
    weekNo: 6,
    dayLabel: "Day 2: File Explorer",
    title: "Video 95: Changing the view: icons, list and details",
    durationMinutes: 4,
    description:
      "Switch between Large icons for photos, List for many files, and Details for name, date, type, and size.\nStudent task: Look at the Pictures folder in Large icons and the Documents folder in Details. Then try List too.",
  },
  {
    videoNo: 96,
    weekNo: 6,
    dayLabel: "Day 2: File Explorer",
    title: "Video 96: Sorting files",
    durationMinutes: 3,
    description:
      "Sort folders by Name, Date modified, Type, or Size to locate the newest files fast.\nStudent task: Sort your Downloads folder by date.",
  },
  {
    videoNo: 97,
    weekNo: 6,
    dayLabel: "Day 3: Making and naming folders",
    title: "Video 97: Making a new folder",
    durationMinutes: 4,
    description:
      "Create folders in the exact right location using right-click, New button, or Ctrl + Shift + N.\nStudent task: Make a folder named 'Practice' in Documents, with two folders inside it: 'Test 1' and 'Test 2'.",
  },
  {
    videoNo: 98,
    weekNo: 6,
    dayLabel: "Day 3: Making and naming folders",
    title: "Video 98: Renaming a file or folder",
    durationMinutes: 3,
    description:
      "Rename items cleanly with F2 or right-click while leaving file extensions intact.\nStudent task: Rename the 'Test 2' folder to 'Test Do' with F2. Then use right-click > Rename to change it back to 'Test 2'.",
  },
  {
    videoNo: 99,
    weekNo: 6,
    dayLabel: "Day 3: Making and naming folders",
    title: "Video 99: How to choose a good name",
    durationMinutes: 4,
    description:
      "Use clear, dated, consistent names and avoid forbidden Windows characters (\\ / : * ? \" < > |).\nStudent task: Make a 'Computer Course' folder in Documents, with Module 1 to Module 4 inside it.",
  },
  {
    videoNo: 100,
    weekNo: 6,
    dayLabel: "Day 4: Saving in the right place",
    title: "Video 100: Save vs Save As: the difference",
    durationMinutes: 4,
    description:
      "Know when Ctrl + S overwrites the current file vs when Save As creates a separate safe copy.\nStudent task: Make a file named 'Mera Taaruf' (About Me) in Notepad and save it. Then use Save As to make a copy named 'Mera Taaruf 2'.",
  },
  {
    videoNo: 101,
    weekNo: 6,
    dayLabel: "Day 4: Saving in the right place",
    title: "Video 101: Choosing the place when saving",
    durationMinutes: 5,
    description:
      "Always check the Save dialog address bar and left sidebar before typing a file name and saving.\nStudent task: Type two lines in Notepad and save the file as 'Pehli File' (First File) in 'Computer Course > Module 3'. Then check it in File Explorer.",
  },
  {
    videoNo: 102,
    weekNo: 6,
    dayLabel: "Day 4: Saving in the right place",
    title: "Video 102: Opening a saved file again",
    durationMinutes: 3,
    description:
      "Reopen saved files via File Explorer, File > Open (Ctrl + O), or Recent lists.\nStudent task: Make three Notepad files and save them in 'Computer Course > Module 3'.",
  },
  {
    videoNo: 103,
    weekNo: 6,
    dayLabel: "Day 5: Practice and Assignment 6",
    title: "Video 103: Practice: school and home folders",
    durationMinutes: 5,
    description:
      "Build a complete nested folder tree for School and Ghar (Home) and inspect it via navigation pane arrows.\nStudent task: Make both the 'School' and 'Ghar' (Home) folders on your computer, with all the folders inside them. This gets you ready for Assignment 6.",
  },
  {
    videoNo: 104,
    weekNo: 6,
    dayLabel: "Day 5: Practice and Assignment 6",
    title: "Video 104: Assignment 6",
    durationMinutes: 3,
    description:
      "Instructions for expanding your School & Home folders and uploading a clear File Explorer photo.\nStudent task: Submit Assignment 6 by Sunday night.",
  },

  // ---- WEEK 7: Files and Folders Management (Videos 105–121, 17 videos, 60 min) ----
  {
    videoNo: 105,
    weekNo: 7,
    dayLabel: "Day 1: Copy, cut and paste",
    title: "Video 105: Copy vs Cut: the difference",
    durationMinutes: 4,
    description:
      "Understand Copy (duplicate, safe for backups) vs Cut (move to a new folder).\nStudent task: In your notebook, write the difference between copy and cut, with one example of each.",
  },
  {
    videoNo: 106,
    weekNo: 7,
    dayLabel: "Day 1: Copy, cut and paste",
    title: "Video 106: Copy and paste with right-click",
    durationMinutes: 3,
    description:
      "Step-by-step right-click Copy and Paste on Windows 10 and 11, then verify the file exists in both folders.\nStudent task: Copy a file from Documents with right-click, paste it on the Desktop, and check both places.",
  },
  {
    videoNo: 107,
    weekNo: 7,
    dayLabel: "Day 1: Copy, cut and paste",
    title: "Video 107: Copy, cut and paste with the keyboard",
    durationMinutes: 3,
    description:
      "Speed up file moves with Ctrl + C, Ctrl + X, and Ctrl + V and recognize faded cut icons.\nStudent task: Practice: copy one file with Ctrl + C and move one file with Ctrl + X.",
  },
  {
    videoNo: 108,
    weekNo: 7,
    dayLabel: "Day 1: Copy, cut and paste",
    title: "Video 108: Drag to move or copy",
    durationMinutes: 4,
    description:
      "Use side-by-side folders to drag files safely: same drive moves, different drive copies, hold Ctrl to always copy.\nStudent task: Copy one file and move one file by dragging.",
  },
  {
    videoNo: 109,
    weekNo: 7,
    dayLabel: "Day 2: Selecting many files at once",
    title: "Video 109: Select all files at once (Ctrl + A)",
    durationMinutes: 3,
    description:
      "Select every item in a folder at once to copy or move together, and clear selection safely.\nStudent task: In a practice folder, select all files with Ctrl + A and copy them into a new folder on the Desktop.",
  },
  {
    videoNo: 110,
    weekNo: 7,
    dayLabel: "Day 2: Selecting many files at once",
    title: "Video 110: Shift + click: files in a row",
    durationMinutes: 3,
    description:
      "Select a continuous range of files using Shift + click or Shift + Arrow keys in List/Details view.\nStudent task: In a folder, select the first to the fifth file with Shift + click and copy them into a new folder.",
  },
  {
    videoNo: 111,
    weekNo: 7,
    dayLabel: "Day 2: Selecting many files at once",
    title: "Video 111: Ctrl + click: separate files",
    durationMinutes: 3,
    description:
      "Pick specific non-adjacent files with Ctrl + click and combine Shift + click with Ctrl + click.\nStudent task: In a folder, select 3 files from different places with Ctrl + click and copy them into a new folder.",
  },
  {
    videoNo: 112,
    weekNo: 7,
    dayLabel: "Day 2: Selecting many files at once",
    title: "Video 112: Draw a box with the mouse to select",
    durationMinutes: 3,
    description:
      "Drag a blue selection box around nearby files or use Item check boxes in Windows 11.\nStudent task: Select five files at once and move them to another folder.",
  },
  {
    videoNo: 113,
    weekNo: 7,
    dayLabel: "Day 3: Delete and restore",
    title: "Video 113: Deleting a file",
    durationMinutes: 3,
    description:
      "Remove unwanted files safely via Delete key or right-click so they move to the Recycle Bin first.\nStudent task: Delete a practice file and see that the Recycle Bin icon on the Desktop now shows papers.",
  },
  {
    videoNo: 114,
    weekNo: 7,
    dayLabel: "Day 3: Delete and restore",
    title: "Video 114: Restore from the Recycle Bin",
    durationMinutes: 4,
    description:
      "Check Original Location and Date Deleted inside the Recycle Bin and restore accidentally deleted files.\nStudent task: Open the Recycle Bin, see what is inside, then Restore a practice file and check its old place.",
  },
  {
    videoNo: 115,
    weekNo: 7,
    dayLabel: "Day 3: Delete and restore",
    title: "Video 115: Permanent delete, and staying safe",
    durationMinutes: 4,
    description:
      "Know what bypasses the Recycle Bin—Shift + Delete, USB deletes, and huge files—and read warnings carefully.\nStudent task: Delete a file and bring it back from the Recycle Bin.",
  },
  {
    videoNo: 116,
    weekNo: 7,
    dayLabel: "Day 4: Finding a lost file",
    title: "Video 116: Find a file from the Start menu",
    durationMinutes: 3,
    description:
      "Type part of a file name in the Start menu and filter under Documents to find files fast.\nStudent task: Type one word of a file name in the Start menu, find the file and open it.",
  },
  {
    videoNo: 117,
    weekNo: 7,
    dayLabel: "Day 4: Finding a lost file",
    title: "Video 117: Search in File Explorer",
    durationMinutes: 4,
    description:
      "Search a specific folder or all of This PC, then use Open file location to see where a file lives.\nStudent task: Search in This PC to find a file, and use Open file location to see where it really is.",
  },
  {
    videoNo: 118,
    weekNo: 7,
    dayLabel: "Day 4: Finding a lost file",
    title: "Video 118: Search by type and date",
    durationMinutes: 4,
    description:
      "Use wildcard filters like *.pdf, *.jpg, *.docx, *.xlsx, *.mp4 plus Date modified and Size filters.\nStudent task: Search *.pdf in Documents and count the PDF files. Then find last week's files.",
  },
  {
    videoNo: 119,
    weekNo: 7,
    dayLabel: "Day 4: Finding a lost file",
    title: "Video 119: Recent files",
    durationMinutes: 3,
    description:
      "Reopen files quickly via Recent lists in File Explorer, Word/Excel, and the Windows 11 Start menu.\nStudent task: Find a file from last week using search.",
  },
  {
    videoNo: 120,
    weekNo: 7,
    dayLabel: "Day 5: Practice and Assignment 7",
    title: "Video 120: Practice: clean up the Messy Folder",
    durationMinutes: 6,
    description:
      "Extract the 20-file Messy Folder zip, sort by Type, and organize items into Pictures, Documents, Music, and Videos.\nStudent task: Organize the Messy Folder: create four folders and put all 20 files in the right folders. Do not forget the before and after photos.",
  },
  {
    videoNo: 121,
    weekNo: 7,
    dayLabel: "Day 5: Practice and Assignment 7",
    title: "Video 121: Assignment 7",
    durationMinutes: 3,
    description:
      "Instructions for uploading clear before and after photos of your organized Messy Folder.\nStudent task: Upload Assignment 7 on the LMS by Sunday, 12 midnight.",
  },

  // ---- WEEK 8: Files and Folders Management (Videos 122–138, 17 videos, 63 min) ----
  {
    videoNo: 122,
    weekNo: 8,
    dayLabel: "Day 1: File types",
    title: "Video 122: What is an extension and how to show it",
    durationMinutes: 4,
    description:
      "Reveal hidden file extensions in Windows 10 and 11 and learn why you should never change them while renaming.\nStudent task: Turn on extensions on your computer and write the full names of any three files, with the extension, in your notebook.",
  },
  {
    videoNo: 123,
    weekNo: 8,
    dayLabel: "Day 1: File types",
    title: "Video 123: Document files",
    durationMinutes: 4,
    description:
      "Recognize common document extensions: .docx/.doc (Word), .xlsx/.xls (Excel), .pdf, and .txt (Notepad).\nStudent task: Find one .docx, one .xlsx, one .pdf and one .txt file on your computer and write their names.",
  },
  {
    videoNo: 124,
    weekNo: 8,
    dayLabel: "Day 1: File types",
    title: "Video 124: Picture, sound and video files",
    durationMinutes: 4,
    description:
      "Identify .jpg/.png images, .mp3 audio, and large .mp4 video files and which players open them.\nStudent task: Write the extension and size of one file each from your Pictures, Music and Videos folders.",
  },
  {
    videoNo: 125,
    weekNo: 8,
    dayLabel: "Day 1: File types",
    title: "Video 125: .exe and .zip: be careful",
    durationMinutes: 4,
    description:
      "Spot risky .exe installers, double extensions like photo.jpg.exe, and unknown .zip archives.\nStudent task: Look in your Downloads folder for any .exe or .zip files and write their names.",
  },
  {
    videoNo: 126,
    weekNo: 8,
    dayLabel: "Day 1: File types",
    title: "Video 126: Open with: choose the program for a file",
    durationMinutes: 3,
    description:
      "Use right-click > Open with to pick the right app once or set a new default program.\nStudent task: Write the types of 10 files on your computer, with their extensions.",
  },
  {
    videoNo: 127,
    weekNo: 8,
    dayLabel: "Day 2: Working with USB",
    title: "Video 127: Copying files to a USB",
    durationMinutes: 4,
    description:
      "Copy folders to a USB drive cleanly, wait for the transfer bar to complete, verify files, and Eject.\nStudent task: Copy the 'Computer Course' folder to your USB.",
  },
  {
    videoNo: 128,
    weekNo: 8,
    dayLabel: "Day 2: Working with USB",
    title: "Video 128: Bringing files from a USB to the computer",
    durationMinutes: 3,
    description:
      "Copy files from a USB into a proper folder before editing so you never damage files on someone else's drive.\nStudent task: Copy one file from a USB to a new folder on your computer, then eject the USB.",
  },
  {
    videoNo: 129,
    weekNo: 8,
    dayLabel: "Day 2: Working with USB",
    title: "Video 129: USB safety: format and viruses",
    durationMinutes: 4,
    description:
      "Avoid accidental Format prompts, scan USB drives with Microsoft Defender, and recognize virus signs.\nStudent task: Scan your USB with Microsoft Defender and write the result in your notebook.",
  },
  {
    videoNo: 130,
    weekNo: 8,
    dayLabel: "Day 3: Zip",
    title: "Video 130: What is a zip and why use it",
    durationMinutes: 3,
    description:
      "Learn how .zip archives bundle many files and folders into one easy attachment for email or LMS upload.\nStudent task: Write the size of the Week 7 Messy Folder zip and the name shown in its Type column.",
  },
  {
    videoNo: 131,
    weekNo: 8,
    dayLabel: "Day 3: Zip",
    title: "Video 131: Making a zip",
    durationMinutes: 3,
    description:
      "Compress files or folders into a .zip archive on both Windows 10 and Windows 11.\nStudent task: Make a zip of your 'Computer Course' folder.",
  },
  {
    videoNo: 132,
    weekNo: 8,
    dayLabel: "Day 3: Zip",
    title: "Video 132: Opening a zip (Extract)",
    durationMinutes: 4,
    description:
      "Extract All before editing files so your changes are properly saved inside a real folder.\nStudent task: Make a zip of a folder, then extract it.",
  },
  {
    videoNo: 133,
    weekNo: 8,
    dayLabel: "Day 4: Backup",
    title: "Video 133: What is a backup and why it matters",
    durationMinutes: 4,
    description:
      "Understand why a true backup lives in a separate place and protects against loss, theft, viruses, and mistakes.\nStudent task: Write in your notebook the 5 files or folders you would hate most to lose.",
  },
  {
    videoNo: 134,
    weekNo: 8,
    dayLabel: "Day 4: Backup",
    title: "Video 134: Backup to a USB or external drive",
    durationMinutes: 4,
    description:
      "Save dated backup folders of your important personal documents and store the drive safely.\nStudent task: Back up your Documents folder to a dated folder on your USB.",
  },
  {
    videoNo: 135,
    weekNo: 8,
    dayLabel: "Day 4: Backup",
    title: "Video 135: Online backup: introduction to Google Drive",
    durationMinutes: 4,
    description:
      "Use free 15 GB Google Drive storage to upload files and folders accessible from both PC and phone.\nStudent task: If you have a Gmail account, upload one file to Google Drive. If not, open drive.google.com and look around.",
  },
  {
    videoNo: 136,
    weekNo: 8,
    dayLabel: "Day 4: Backup",
    title: "Video 136: Weekly backup routine",
    durationMinutes: 3,
    description:
      "Turn backups into a simple weekly habit using Date modified and monthly spot checks.\nStudent task: Write your backup plan: what, where, when.",
  },
  {
    videoNo: 137,
    weekNo: 8,
    dayLabel: "Day 5: Practice, Assignment 8 and Quiz 3",
    title: "Video 137: Practice: backing up the course folder",
    durationMinutes: 5,
    description:
      "Zip your Computer Course folder, test extracting it from a USB, and upload a copy to Google Drive.\nStudent task: Zip your 'Computer Course' folder, back it up to a USB or Google Drive, and take a photo of it with your phone.",
  },
  {
    videoNo: 138,
    weekNo: 8,
    dayLabel: "Day 5: Practice, Assignment 8 and Quiz 3",
    title: "Video 138: Assignment 8 and Quiz 3",
    durationMinutes: 3,
    description:
      "Submit your course zip backup + proof photo (Assignment 8) and complete timed Quiz 3 on Module 3.\nStudent task: Finish Assignment 8 and Quiz 3 by Sunday night.",
  },

  // ---- WEEK 9: Basic Computer Skills (Videos 139–156, 18 videos, 72 min) ----
  {
    videoNo: 139,
    weekNo: 9,
    dayLabel: "Day 1: Notepad",
    title: "Video 139: Opening Notepad and typing",
    durationMinutes: 4,
    description:
      "Open Notepad, type plain text with Word wrap, and use Enter and Backspace cleanly.\nStudent task: Open Notepad and type your name, your city and three favourite foods, each on its own line.",
  },
  {
    videoNo: 140,
    weekNo: 9,
    dayLabel: "Day 1: Notepad",
    title: "Video 140: Saving in Notepad and opening again",
    durationMinutes: 4,
    description:
      "Save .txt notes in the right folder using Ctrl + S and reopen them later from File Explorer.\nStudent task: Write 5 lines in Notepad and save them as 'Meri Diary' in Computer Course > Module 4. Close the file and open it again.",
  },
  {
    videoNo: 141,
    weekNo: 9,
    dayLabel: "Day 1: Notepad",
    title: "Video 141: Font size and zoom",
    durationMinutes: 3,
    description:
      "Adjust readability with Font settings, Ctrl + scroll zoom, and reset view with Ctrl + 0.\nStudent task: Write today's diary in Notepad and save it.",
  },
  {
    videoNo: 142,
    weekNo: 9,
    dayLabel: "Day 2: MS Word",
    title: "Video 142: What is Word and where to get it",
    durationMinutes: 4,
    description:
      "See how Microsoft Word builds letters and CVs, plus free alternatives like Word Online, Google Docs, and LibreOffice.\nStudent task: Type Word in Start on your computer. If you find it, open it. If not, open office.com and check that Word is there.",
  },
  {
    videoNo: 143,
    weekNo: 9,
    dayLabel: "Day 2: MS Word",
    title: "Video 143: The Word screen: ribbon and page",
    durationMinutes: 5,
    description:
      "Navigate Blank documents, the Home/Insert/Layout ribbon tabs, and the bottom status bar.\nStudent task: Open a Blank document in Word and click the Home, Insert and Layout tabs once each.",
  },
  {
    videoNo: 144,
    weekNo: 9,
    dayLabel: "Day 2: MS Word",
    title: "Video 144: Typing a letter",
    durationMinutes: 5,
    description:
      "Draft a formal leave application using proper structure and fix red-wavy spelling mistakes with right-click.\nStudent task: Type the text of a leave application in Word, without any formatting for now.",
  },
  {
    videoNo: 145,
    weekNo: 9,
    dayLabel: "Day 2: MS Word",
    title: "Video 145: Font, size and Bold",
    durationMinutes: 4,
    description:
      "Follow the golden rule—select first, then change—with font family, size, Bold (Ctrl+B), Italic (Ctrl+I), and Underline (Ctrl+U).\nStudent task: Make the Subject of your application bold and set its size to 14.",
  },
  {
    videoNo: 146,
    weekNo: 9,
    dayLabel: "Day 2: MS Word",
    title: "Video 146: Alignment and saving",
    durationMinutes: 4,
    description:
      "Align paragraphs with Ctrl + L/E/R/J and save your finished .docx letter safely.\nStudent task: Type your leave application and save it.",
  },
  {
    videoNo: 147,
    weekNo: 9,
    dayLabel: "Day 3: MS Excel",
    title: "Video 147: What is Excel: rows, columns and cells",
    durationMinutes: 5,
    description:
      "Understand spreadsheets, column letters, row numbers, cell addresses like B3, and the Name Box.\nStudent task: Open Excel. Type your name in A1, your city in B1 and your age in A2.",
  },
  {
    videoNo: 148,
    weekNo: 9,
    dayLabel: "Day 3: MS Excel",
    title: "Video 148: Making a list in Excel",
    durationMinutes: 4,
    description:
      "Build a clean grocery table using Tab and Enter, plain numeric prices, bold headers, and .xlsx saving.\nStudent task: Start a grocery list in Excel: a heading row and at least 4 items.",
  },
  {
    videoNo: 149,
    weekNo: 9,
    dayLabel: "Day 3: MS Excel",
    title: "Video 149: Making a column wider",
    durationMinutes: 3,
    description:
      "Fix cut-off text and #### display errors by dragging column borders or double-clicking to AutoFit.\nStudent task: In your grocery list, double-click to AutoFit column A.",
  },
  {
    videoNo: 150,
    weekNo: 9,
    dayLabel: "Day 3: MS Excel",
    title: "Video 150: Totals with AutoSum",
    durationMinutes: 4,
    description:
      "Calculate dynamic column totals instantly using AutoSum (Σ), =SUM(...), or Alt + =.\nStudent task: Make a grocery list of 8 items in Excel and find the total.",
  },
  {
    videoNo: 151,
    weekNo: 9,
    dayLabel: "Day 4: Calculator and screenshots",
    title: "Video 151: Using the Calculator",
    durationMinutes: 4,
    description:
      "Run fast arithmetic using keyboard operators (* /), %, and Calculation History in Windows Calculator.\nStudent task: Find 15% of 1250 in Calculator and check it in History.",
  },
  {
    videoNo: 152,
    weekNo: 9,
    dayLabel: "Day 4: Calculator and screenshots",
    title: "Video 152: Screenshots: Print Screen",
    durationMinutes: 3,
    description:
      "Capture crisp full-screen screenshots with Win + Print Screen and find them in Pictures > Screenshots.\nStudent task: Take a screenshot of your screen with Windows key + Print Screen and find it in Pictures > Screenshots.",
  },
  {
    videoNo: 153,
    weekNo: 9,
    dayLabel: "Day 4: Calculator and screenshots",
    title: "Video 153: Snipping Tool (Windows + Shift + S)",
    durationMinutes: 4,
    description:
      "Capture just part of your screen using Rectangle, Freeform, Window, or Full screen snips.\nStudent task: Snip only the Calculator with Snipping Tool and save it in the Module 4 folder.",
  },
  {
    videoNo: 154,
    weekNo: 9,
    dayLabel: "Day 4: Calculator and screenshots",
    title: "Video 154: Where screenshots go and how to send them",
    durationMinutes: 3,
    description:
      "Locate recent screenshots by Date modified, rename them clearly, paste in chat/email, or upload to LMS.\nStudent task: Do a calculation in Calculator and save a screenshot of it.",
  },
  {
    videoNo: 155,
    weekNo: 9,
    dayLabel: "Day 5: Practice and Assignment 9",
    title: "Video 155: Print preview and printing",
    durationMinutes: 5,
    description:
      "Check Print Preview (Ctrl + P), select printer/copies/pages, and troubleshoot basic printing issues.\nStudent task: Look at the print preview of your application. If you have a printer, print one copy.",
  },
  {
    videoNo: 156,
    weekNo: 9,
    dayLabel: "Day 5: Practice and Assignment 9",
    title: "Video 156: No printer? Make a PDF, and Assignment 9",
    durationMinutes: 4,
    description:
      "Save any document as a PDF using Microsoft Print to PDF and prepare Assignment 9 for submission.\nStudent task: Submit Assignment 9 by Sunday night.",
  },

  // ---- WEEK 10: Basic Computer Skills (Videos 157–173, 17 videos, 66 min) ----
  {
    videoNo: 157,
    weekNo: 10,
    dayLabel: "Day 1: The Internet Browser",
    title: "Video 157: What is a browser? Edge and Chrome",
    durationMinutes: 4,
    description:
      "Understand web browsers (Microsoft Edge and Google Chrome) and their core controls.\nStudent task: Find out whether your computer has Edge or Chrome, then open it and close it.",
  },
  {
    videoNo: 158,
    weekNo: 10,
    dayLabel: "Day 1: The Internet Browser",
    title: "Video 158: Opening a website: the address bar",
    durationMinutes: 3,
    description:
      "Type exact URLs in the address bar and spot fake websites vs safe https lock connections.\nStudent task: Type thecenturyacademy.com in the address bar and open the academy website.",
  },
  {
    videoNo: 159,
    weekNo: 10,
    dayLabel: "Day 1: The Internet Browser",
    title: "Video 159: How to search on Google",
    durationMinutes: 5,
    description:
      "Use short keywords to search Google, skip Sponsored ads, and verify facts on more than one site.\nStudent task: Search for the answers to five questions and write them in your notebook.",
  },
  {
    videoNo: 160,
    weekNo: 10,
    dayLabel: "Day 1: The Internet Browser",
    title: "Video 160: Tabs, Back and Refresh",
    durationMinutes: 4,
    description:
      "Manage multiple websites with Ctrl + T (new tab), Ctrl + W (close), Ctrl + Shift + T (reopen), and F5.\nStudent task: Open three tabs with a different website in each, then close them all with Ctrl + W.",
  },
  {
    videoNo: 161,
    weekNo: 10,
    dayLabel: "Day 1: The Internet Browser",
    title: "Video 161: Making a bookmark",
    durationMinutes: 3,
    description:
      "Save frequently visited sites like the LMS to the Bookmarks bar with Ctrl + D.\nStudent task: Make a bookmark for the LMS website.",
  },
  {
    videoNo: 162,
    weekNo: 10,
    dayLabel: "Day 2: Passwords",
    title: "Video 162: How to spot a weak password",
    durationMinutes: 3,
    description:
      "Identify easily guessed passwords like 123456, names, or phone numbers, and avoid reusing passwords.\nStudent task: Think about your own password: is it on the weak list? Do not tell anyone. Just write Yes or No in your notebook.",
  },
  {
    videoNo: 163,
    weekNo: 10,
    dayLabel: "Day 2: Passwords",
    title: "Video 163: Making a strong password",
    durationMinutes: 4,
    description:
      "Build memorable 12+ character passwords mixing letters, numbers, and symbols with unrelated words.\nStudent task: Make three practice strong passwords (never send your real password to anyone).",
  },
  {
    videoNo: 164,
    weekNo: 10,
    dayLabel: "Day 2: Passwords",
    title: "Video 164: Never share your OTP or password",
    durationMinutes: 3,
    description:
      "Recognize OTP scams—real banks and companies never ask for your password or one-time verification code.\nStudent task: Tell your family: a bank or company never asks for your OTP or password.",
  },
  {
    videoNo: 165,
    weekNo: 10,
    dayLabel: "Day 3: Email",
    title: "Video 165: What is email? Making a Gmail account",
    durationMinutes: 6,
    description:
      "Create a secure Gmail account step by step with mobile verification and safe password habits.\nStudent task: Make a Gmail account if you do not have one.",
  },
  {
    videoNo: 166,
    weekNo: 10,
    dayLabel: "Day 3: Email",
    title: "Video 166: The Gmail screen",
    durationMinutes: 4,
    description:
      "Navigate Inbox, unread bold mail, Sent, Drafts, Spam, search mail, and the Compose button.\nStudent task: Open Gmail, find Inbox, Sent, Drafts and Spam on the left, and click each one.",
  },
  {
    videoNo: 167,
    weekNo: 10,
    dayLabel: "Day 3: Email",
    title: "Video 167: Writing and sending an email",
    durationMinutes: 5,
    description:
      "Write polite, clear emails with recipient address, subject line, body, proofread check, and Sent confirmation.\nStudent task: Send a short greeting email to a family member or friend and check it in Sent.",
  },
  {
    videoNo: 168,
    weekNo: 10,
    dayLabel: "Day 3: Email",
    title: "Video 168: Reply and Forward",
    durationMinutes: 4,
    description:
      "Use Reply, Reply all, and Forward correctly and stay safe from suspicious Spam links.\nStudent task: Send a 3-line email about yourself to the course email. [Instructor: give the course email address here.]",
  },
  {
    videoNo: 169,
    weekNo: 10,
    dayLabel: "Day 4: Downloads",
    title: "Video 169: Downloading a file",
    durationMinutes: 3,
    description:
      "Understand downloading vs uploading and save files only from trusted websites.\nStudent task: Download this week's PDF notes from the LMS.",
  },
  {
    videoNo: 170,
    weekNo: 10,
    dayLabel: "Day 4: Downloads",
    title: "Video 170: Where do downloads go? (Ctrl + J)",
    durationMinutes: 3,
    description:
      "Open the browser Downloads list (Ctrl + J), jump with Show in folder, and file items neatly.\nStudent task: Find your downloaded file in the Downloads folder and move it to your course folder.",
  },
  {
    videoNo: 171,
    weekNo: 10,
    dayLabel: "Day 4: Downloads",
    title: "Video 171: Safe downloads: fake buttons",
    durationMinutes: 4,
    description:
      "Spot fake ad Download buttons, delete disguised .exe downloads, and trust browser safety warnings.\nStudent task: Download a PDF and move it to your course folder.",
  },
  {
    videoNo: 172,
    weekNo: 10,
    dayLabel: "Day 5: Practice and Assignment 10",
    title: "Video 172: Practice: sending a file by email",
    durationMinutes: 5,
    description:
      "Attach files with the paper clip icon, wait for upload completion, write a clear subject, and verify in Sent.\nStudent task: Send an email with a file to yourself or a family member and check it in Sent.",
  },
  {
    videoNo: 173,
    weekNo: 10,
    dayLabel: "Day 5: Practice and Assignment 10",
    title: "Video 173: Assignment 10",
    durationMinutes: 3,
    description:
      "Download a PDF, email it as an attachment to the course address, and upload a screenshot of Sent.\nStudent task: Submit Assignment 10 by Sunday night.",
  },

  // ---- WEEK 11: Basic Computer Skills (Videos 174–189, 16 videos, 61 min) ----
  {
    videoNo: 174,
    weekNo: 11,
    dayLabel: "Day 1: Paint",
    title: "Video 174: Opening Paint and using the brush",
    durationMinutes: 4,
    description:
      "Open Paint, explore the Canvas and tools, choose brushes/colors, and fix mistakes with Ctrl + Z or Eraser.\nStudent task: In Paint, draw a house or a tree using two colors and two sizes.",
  },
  {
    videoNo: 175,
    weekNo: 11,
    dayLabel: "Day 1: Paint",
    title: "Video 175: Shapes, colors and Fill",
    durationMinutes: 4,
    description:
      "Draw crisp shapes (hold Shift for perfect circles/squares) and use Fill with color using Color 1 and Color 2.\nStudent task: Hold Shift to draw a perfect circle and a perfect square, and fill each one with a different color.",
  },
  {
    videoNo: 176,
    weekNo: 11,
    dayLabel: "Day 1: Paint",
    title: "Video 176: Adding text",
    durationMinutes: 3,
    description:
      "Use the Text tool (A) with font formatting and Transparent background to label images cleanly.\nStudent task: In Paint, draw a circle and write your name under it.",
  },
  {
    videoNo: 177,
    weekNo: 11,
    dayLabel: "Day 1: Paint",
    title: "Video 177: Cropping and resizing a photo",
    durationMinutes: 5,
    description:
      "Work on a copy to crop extra edges, resize with aspect ratio locked, and save as PNG or JPEG.\nStudent task: In Paint, make a card with your name and save it.",
  },
  {
    videoNo: 178,
    weekNo: 11,
    dayLabel: "Day 2: Photos",
    title: "Video 178: Viewing pictures in the Photos app",
    durationMinutes: 3,
    description:
      "Browse images, zoom with Ctrl + scroll, and rotate photos 90 degrees with Ctrl + R.\nStudent task: View 5 photos in the Photos app, zoom into one and rotate one.",
  },
  {
    videoNo: 179,
    weekNo: 11,
    dayLabel: "Day 2: Photos",
    title: "Video 179: Making folders for photos",
    durationMinutes: 4,
    description:
      "Transfer photos from phone DCIM or WhatsApp Web and sort events neatly into Pictures subfolders.\nStudent task: Make folders for two events in Pictures and put at least 3 photos in each.",
  },
  {
    videoNo: 180,
    weekNo: 11,
    dayLabel: "Day 2: Photos",
    title: "Video 180: Renaming and sorting photos",
    durationMinutes: 4,
    description:
      "Replace generic IMG_ names with batch F2 renaming and organize images by Date taken and Size.\nStudent task: Organize 10 photos into two folders, with clear names.",
  },
  {
    videoNo: 181,
    weekNo: 11,
    dayLabel: "Day 3: Music and videos",
    title: "Video 181: Playing videos and songs",
    durationMinutes: 4,
    description:
      "Play media in Windows Media Player or Movies & TV using Space (pause/play), arrows, and F11 full screen.\nStudent task: Play a video: pause it, move it forward, make it full screen and go back with Esc.",
  },
  {
    videoNo: 182,
    weekNo: 11,
    dayLabel: "Day 3: Music and videos",
    title: "Video 182: Fixing sound problems",
    durationMinutes: 4,
    description:
      "Check taskbar mute, player volume, Sound output device, cables, and restart to restore missing audio.\nStudent task: Open Sound settings on your computer and check which output device is selected.",
  },
  {
    videoNo: 183,
    weekNo: 11,
    dayLabel: "Day 3: Music and videos",
    title: "Video 183: VLC player",
    durationMinutes: 3,
    description:
      "Play almost any video format using free VLC media player and set it as default with Open with > Always.\nStudent task: Open a video in VLC and play it.",
  },
  {
    videoNo: 184,
    weekNo: 11,
    dayLabel: "Day 4: Staying safe from viruses",
    title: "Video 184: What a virus is and how it gets in",
    durationMinutes: 4,
    description:
      "Learn how viruses harm computers, how they spread (USBs, cracks, fake links), and warning signs.\nStudent task: Write 4 ways a virus gets in and 3 signs of a virus in your notebook.",
  },
  {
    videoNo: 185,
    weekNo: 11,
    dayLabel: "Day 4: Staying safe from viruses",
    title: "Video 185: Windows Security and a quick scan",
    durationMinutes: 4,
    description:
      "Run a free virus Quick scan using built-in Microsoft Defender and capture a screenshot of the result.\nStudent task: Run a quick scan and take a screenshot of the result.",
  },
  {
    videoNo: 186,
    weekNo: 11,
    dayLabel: "Day 4: Staying safe from viruses",
    title: "Video 186: Windows Update",
    durationMinutes: 3,
    description:
      "Keep Windows patched against security threats, schedule restarts conveniently, and never shut off during updates.\nStudent task: Open Windows Update in Settings and click Check for updates.",
  },
  {
    videoNo: 187,
    weekNo: 11,
    dayLabel: "Day 4: Staying safe from viruses",
    title: "Video 187: 5 rules for staying safe",
    durationMinutes: 4,
    description:
      "Summary checklist of five golden habits: trusted software, scan USBs, avoid scams, update Windows, keep backups.\nStudent task: Write the five rules in your notebook and put them up near your computer.",
  },
  {
    videoNo: 188,
    weekNo: 11,
    dayLabel: "Day 5: Practice, Assignment 11 and Quiz 4",
    title: "Video 188: Practice: a photo folder with captions",
    durationMinutes: 5,
    description:
      "Caption 10 photos clearly by renaming files or arranging them with descriptions in a Word document.\nStudent task: Make a folder or a Word file of 10 photos with captions. This is the first part of Assignment 11.",
  },
  {
    videoNo: 189,
    weekNo: 11,
    dayLabel: "Day 5: Practice, Assignment 11 and Quiz 4",
    title: "Video 189: Assignment 11 and Quiz 4",
    durationMinutes: 3,
    description:
      "Zip your captioned photos + virus scan screenshot (Assignment 11) and complete timed Quiz 4 on Module 4.\nStudent task: Submit Assignment 11 and Quiz 4 by Sunday night.",
  },

  // ---- WEEK 12: Final Project (Videos 190–201, 12 videos, 47 min) ----
  {
    videoNo: 190,
    weekNo: 12,
    dayLabel: "Day 1: Final project plan",
    title: "Video 190: What is the final project?",
    durationMinutes: 4,
    description:
      "Overview of the 25-mark 'Mera Computer Portfolio' folder structure, required files, deadline, and certificate link.\nStudent task: Write the final project checklist in your notebook: Word, Excel, Notepad, pictures and PDF.",
  },
  {
    videoNo: 191,
    weekNo: 12,
    dayLabel: "Day 1: Final project plan",
    title: "Video 191: Creating the portfolio folder",
    durationMinutes: 4,
    description:
      "Build 'Mera Computer Portfolio' inside Documents with four subfolders: Documents, Sheets, Pictures, and Backup.\nStudent task: Create the portfolio folder and the four folders inside it.",
  },
  {
    videoNo: 192,
    weekNo: 12,
    dayLabel: "Day 2: Making the documents",
    title: "Video 192: Your introduction in Word",
    durationMinutes: 5,
    description:
      "Write a formatted 5–8 line personal introduction in Word with bold centered heading and save in Portfolio > Documents.\nStudent task: Write your introduction in Word and save it in Portfolio > Documents.",
  },
  {
    videoNo: 193,
    weekNo: 12,
    dayLabel: "Day 2: Making the documents",
    title: "Video 193: Expenses or timetable in Excel",
    durationMinutes: 5,
    description:
      "Create a 7-row weekly expenses sheet or study timetable with bold headers and AutoSum total in Portfolio > Sheets.\nStudent task: Make a weekly expenses sheet or a study timetable in Excel and save it in Portfolio > Sheets.",
  },
  {
    videoNo: 194,
    weekNo: 12,
    dayLabel: "Day 2: Making the documents",
    title: "Video 194: Course notes in Notepad",
    durationMinutes: 3,
    description:
      "Reflect on 5 things you learned and 1 challenge in a clean .txt file inside Portfolio > Documents.\nStudent task: Make all three documents and save them in the portfolio.",
  },
  {
    videoNo: 195,
    weekNo: 12,
    dayLabel: "Day 3: Pictures and printing",
    title: "Video 195: Adding a picture to a document",
    durationMinutes: 4,
    description:
      "Insert and resize a picture cleanly in your Word introduction and place your Paint name card in Portfolio > Pictures.\nStudent task: Add a picture to your introduction document and put the Paint name card in Portfolio > Pictures.",
  },
  {
    videoNo: 196,
    weekNo: 12,
    dayLabel: "Day 3: Pictures and printing",
    title: "Video 196: Spelling check, then print or PDF",
    durationMinutes: 4,
    description:
      "Review spelling and grammar with F7, preview your layout with Ctrl + P, and save a final PDF copy.\nStudent task: Print your introduction document with its picture, or save it as a PDF.",
  },
  {
    videoNo: 197,
    weekNo: 12,
    dayLabel: "Day 4: Check and backup",
    title: "Video 197: Checking every file",
    durationMinutes: 3,
    description:
      "Open every portfolio item to confirm it loads properly, sits in the right folder, and has a clear name.\nStudent task: Open and check each portfolio file using the checklist.",
  },
  {
    videoNo: 198,
    weekNo: 12,
    dayLabel: "Day 4: Check and backup",
    title: "Video 198: Portfolio zip and backup",
    durationMinutes: 4,
    description:
      "Compress your complete portfolio into a named .zip archive and save a backup to USB or Google Drive.\nStudent task: Make a zip of your portfolio and back it up.",
  },
  {
    videoNo: 199,
    weekNo: 12,
    dayLabel: "Day 5: Final submission",
    title: "Video 199: Uploading the final project to the LMS",
    durationMinutes: 4,
    description:
      "Upload your portfolio zip file inside Week 12 > Final project submission on lms.thecenturyacademy.com and verify status.\nStudent task: Upload your final project to the LMS by Sunday, 12 midnight.",
  },
  {
    videoNo: 200,
    weekNo: 12,
    dayLabel: "Day 5: Final submission",
    title: "Video 200: Course summary and certificate",
    durationMinutes: 4,
    description:
      "Celebrate completing all 4 modules, review certificate requirements, and reflect on your progress.\nStudent task: On the LMS, under this video, write one line: the most useful thing in this course for you.",
  },
  {
    videoNo: 201,
    weekNo: 12,
    dayLabel: "Day 5: Final submission",
    title: "Video 201: What next: the MS Office course",
    durationMinutes: 3,
    description:
      "Plan your next step with The Century Academy's MS Office course and daily 15-minute practice habit.\nStudent task: Look at the academy's courses on thecenturyacademy.com, and set a time for 15 minutes of practice every day.",
  },
];

export const BASIC_COMPUTER_ASSIGNMENTS: CurriculumAssignment[] = [
  {
    weekNo: 1,
    lessonVideoNo: 17,
    title: "Assignment 1: Parts of a Computer, Hardware & Software",
    instructions:
      "Part A: Label the parts of a computer (photo or drawing — monitor, CPU, keyboard, mouse, and two extra devices).\nPart B: List 5 hardware and 5 software examples.\nPart C: Write 10 places where computers are used.\nUpload clear photos by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 2,
    lessonVideoNo: 34,
    title: "Assignment 2: 'My Computer' Sheet",
    instructions:
      "Write your computer's Windows version, RAM and storage; 5 input and 5 output devices; and a 6-point care checklist. Upload a clear photo by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 3,
    lessonVideoNo: 54,
    title: "Assignment 3: Five Programs & Notepad Typing",
    instructions:
      "Part A: Open all five programs (Notepad, Calculator, Paint, File Explorer, Microsoft Edge) so they show on the taskbar and take a mobile photo.\nPart B: Take a photo of your name, city and email typed in Notepad.\nUpload both photos by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 4,
    lessonVideoNo: 71,
    title: "Assignment 4: Clean Desktop & Pinned Apps",
    instructions:
      "Part A: Upload a clear photo of your clean desktop with the taskbar visible.\nPart B: List the 5 apps you pinned to the taskbar and write one line on why for each.\nSubmit by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 5,
    lessonVideoNo: 88,
    title: "Assignment 5: Five Common Problems & Fixes",
    instructions:
      "Make a 3-column table (number, problem, fix) of five common computer problems and their fixes in your own words. Upload a clear photo by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 6,
    lessonVideoNo: 104,
    title: "Assignment 6: School & Home Folder System",
    instructions:
      "Make a full folder system for School and Ghar (Home) with subfolders inside each. Expand all arrows in File Explorer and upload a clear photo by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 7,
    lessonVideoNo: 121,
    title: "Assignment 7: Organize the Messy Folder",
    instructions:
      "Download the Messy Folder zip from Week 7 on the LMS, extract it, and organize all 20 mixed files into Pictures, Documents, Music, and Videos.\nUpload a BEFORE photo (all 20 files mixed up) and an AFTER photo (four organized folders) by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 8,
    lessonVideoNo: 138,
    title: "Assignment 8: Course Folder Zip & Backup",
    instructions:
      "Upload the .zip file of your 'Computer Course' folder and a clear photo of its backup copy on a USB drive or Google Drive. Submit by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 9,
    lessonVideoNo: 156,
    title: "Assignment 9: Leave Application & Excel Grocery List",
    instructions:
      "Upload a printed page (photo) or PDF of your leave application from MS Word, and a screenshot of your grocery list in Excel showing the AutoSum total. Submit by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 10,
    lessonVideoNo: 173,
    title: "Assignment 10: Download PDF & Email Attachment",
    instructions:
      "Download a PDF (such as this week's notes from the LMS) and send it to the course email address as an attachment. Upload a screenshot of the sent email (from Sent folder) by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 11,
    lessonVideoNo: 189,
    title: "Assignment 11: Captioned Photos & Virus Scan",
    instructions:
      "Part 1: Create a folder or Word file of 10 photos with clear captions and zip it.\nPart 2: Run a Windows Security Quick scan and take a screenshot of the result.\nUpload both by Sunday, 12 midnight.",
    maxMarks: 5,
  },
  {
    weekNo: 12,
    lessonVideoNo: 199,
    title: "Final Project: Mera Computer Portfolio",
    instructions:
      "Submit a single .zip file of your 'Mera Computer Portfolio' folder containing Documents (Word intro, Notepad course notes, PDF), Sheets (Excel expenses or timetable), Pictures (Paint name card), and Backup verification.\nOptional: include a 1-minute phone video showing your portfolio.\nWorth 25 marks — required for your course completion certificate.",
    maxMarks: 25,
  },
];

export interface CurriculumQuizQuestion {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D";
  marks: number;
}

export interface CurriculumQuiz {
  weekNo: number;
  title: string;
  description: string;
  timeLimitMinutes: number;
  questions: CurriculumQuizQuestion[];
}

export const BASIC_COMPUTER_QUIZZES: CurriculumQuiz[] = [
  {
    weekNo: 2,
    title: "Quiz 1: Introduction to Computers",
    description: "Module 1 assessment covering Weeks 1–2 (Videos 0 to 34). 10 timed MCQs, 1 mark each.",
    timeLimitMinutes: 15,
    questions: [
      { questionText: "Which part is the brain of the computer?", optionA: "Monitor", optionB: "CPU", optionC: "Keyboard", optionD: "Mouse", correctOption: "B", marks: 1 },
      { questionText: "Input, Process, Output, and what is the fourth word?", optionA: "Printer", optionB: "Storage", optionC: "Software", optionD: "Internet", correctOption: "B", marks: 1 },
      { questionText: "Which of these is an output device?", optionA: "Mouse", optionB: "Mic", optionC: "Speaker", optionD: "Keyboard", correctOption: "C", marks: 1 },
      { questionText: "What is Windows?", optionA: "Hardware", optionB: "An operating system", optionC: "A printer", optionD: "A virus", correctOption: "B", marks: 1 },
      { questionText: "What loses everything in it when the power goes off?", optionA: "RAM", optionB: "Hard disk", optionC: "USB drive", optionD: "Memory card", correctOption: "A", marks: 1 },
      { questionText: "1 GB is about equal to:", optionA: "1000 KB", optionB: "1000 MB", optionC: "1000 TB", optionD: "10 MB", correctOption: "B", marks: 1 },
      { questionText: "Which computer has no battery?", optionA: "Laptop", optionB: "Tablet", optionC: "Smartphone", optionD: "Desktop", correctOption: "D", marks: 1 },
      { questionText: "Which of these is software?", optionA: "USB", optionB: "Printer", optionC: "WhatsApp", optionD: "Monitor", correctOption: "C", marks: 1 },
      { questionText: "What does a UPS do?", optionA: "Runs the internet", optionB: "Keeps the computer on for a short time when the power goes", optionC: "Prints pages", optionD: "Removes viruses", correctOption: "B", marks: 1 },
      { questionText: "What is the problem with using a laptop on a bed?", optionA: "The internet gets faster", optionB: "The air holes get blocked and it overheats", optionC: "The battery gets bigger", optionD: "There is no problem", correctOption: "B", marks: 1 },
    ],
  },
  {
    weekNo: 5,
    title: "Quiz 2: Computer Operations",
    description: "Module 2 assessment covering Weeks 3–5. 10 timed MCQs, 1 mark each.",
    timeLimitMinutes: 15,
    questions: [
      { questionText: "What is the right way to turn off a computer?", optionA: "Pull out the plug", optionB: "Start > Power > Shut down", optionC: "Turn off the monitor", optionD: "Hold the CPU button for a long time", correctOption: "B", marks: 1 },
      { questionText: "How do you open a file or a program?", optionA: "Right-click", optionB: "Double-click", optionC: "Scroll", optionD: "Drag", correctOption: "B", marks: 1 },
      { questionText: "What is the shortcut to lock the computer?", optionA: "Windows key + L", optionB: "Ctrl + L", optionC: "Alt + F4", optionD: "Windows key + D", correctOption: "A", marks: 1 },
      { questionText: "What is the shortcut for Copy?", optionA: "Ctrl + V", optionB: "Ctrl + X", optionC: "Ctrl + C", optionD: "Ctrl + Z", correctOption: "C", marks: 1 },
      { questionText: "What is the shortcut to undo a mistake?", optionA: "Ctrl + Y", optionB: "Ctrl + Z", optionC: "Ctrl + S", optionD: "Ctrl + A", correctOption: "B", marks: 1 },
      { questionText: "What do you open to close a program that is stuck?", optionA: "Paint", optionB: "Task Manager", optionC: "Calculator", optionD: "Settings", correctOption: "B", marks: 1 },
      { questionText: "What is it called when two windows each fill half the screen?", optionA: "Snap", optionB: "Zoom", optionC: "Scroll", optionD: "Sleep", correctOption: "A", marks: 1 },
      { questionText: "Where is the safest place to get software?", optionA: "Any free website", optionB: "The Microsoft Store or the company's own website", optionC: "A WhatsApp group", optionD: "A crack website", correctOption: "B", marks: 1 },
      { questionText: "What should you do before you remove a USB drive?", optionA: "Format", optionB: "Eject", optionC: "Restart", optionD: "Nothing", correctOption: "B", marks: 1 },
      { questionText: "What is the shortcut to open Settings?", optionA: "Windows key + I", optionB: "Windows key + E", optionC: "Ctrl + I", optionD: "Alt + Tab", correctOption: "A", marks: 1 },
    ],
  },
  {
    weekNo: 8,
    title: "Quiz 3: Files and Folders Management",
    description: "Module 3 assessment covering Weeks 6–8. 10 timed MCQs, 1 mark each.",
    timeLimitMinutes: 15,
    questions: [
      { questionText: "What do we call a container that holds files?", optionA: "Folder", optionB: "Drive", optionC: "Icon", optionD: "Taskbar", correctOption: "A", marks: 1 },
      { questionText: "What is the shortcut to open File Explorer?", optionA: "Windows key + E", optionB: "Windows key + D", optionC: "Ctrl + E", optionD: "Alt + E", correctOption: "A", marks: 1 },
      { questionText: "What happens to a file when you cut and paste it?", optionA: "It stays in both places", optionB: "It moves to the new place", optionC: "It is deleted", optionD: "It becomes a zip", correctOption: "B", marks: 1 },
      { questionText: "Where does a deleted file usually go?", optionA: "Downloads", optionB: "Recycle Bin", optionC: "Desktop", optionD: "Documents", correctOption: "B", marks: 1 },
      { questionText: "What is the shortcut to select all files in a folder?", optionA: "Ctrl + A", optionB: "Ctrl + S", optionC: "Shift + A", optionD: "Alt + A", correctOption: "A", marks: 1 },
      { questionText: "What kind of file is .pdf?", optionA: "A song", optionB: "A video", optionC: "A document (PDF)", optionD: "A program", correctOption: "C", marks: 1 },
      { questionText: "Which file from an unknown source should you not open?", optionA: ".txt", optionB: ".jpg", optionC: ".exe", optionD: ".mp3", correctOption: "C", marks: 1 },
      { questionText: "What is it called when many files are packed into one file?", optionA: "Zip", optionB: "Backup", optionC: "Format", optionD: "Eject", correctOption: "A", marks: 1 },
      { questionText: "What is a backup?", optionA: "Deleting files", optionB: "A second copy of important files in another place", optionC: "Renaming a file", optionD: "Installing a program", correctOption: "B", marks: 1 },
      { questionText: "Which key renames a file?", optionA: "F1", optionB: "F2", optionC: "F5", optionD: "F12", correctOption: "B", marks: 1 },
    ],
  },
  {
    weekNo: 11,
    title: "Quiz 4: Basic Computer Skills",
    description: "Module 4 assessment covering Weeks 9–11. 10 timed MCQs, 1 mark each.",
    timeLimitMinutes: 15,
    questions: [
      { questionText: "What is the extension of a Word file?", optionA: ".xlsx", optionB: ".docx", optionC: ".txt", optionD: ".png", correctOption: "B", marks: 1 },
      { questionText: "What is one box in Excel called?", optionA: "Cell", optionB: "Page", optionC: "Slide", optionD: "Tab", correctOption: "A", marks: 1 },
      { questionText: "Which is the easy button for a total in Excel?", optionA: "Bold", optionB: "AutoSum", optionC: "Print", optionD: "Save", correctOption: "B", marks: 1 },
      { questionText: "What is the shortcut to screenshot only part of the screen?", optionA: "Windows key + Shift + S", optionB: "Ctrl + P", optionC: "Alt + Tab", optionD: "Windows key + L", correctOption: "A", marks: 1 },
      { questionText: "With no printer, how can you make a page?", optionA: "Microsoft Print to PDF", optionB: "Delete", optionC: "Zip", optionD: "Restart", correctOption: "A", marks: 1 },
      { questionText: "Which of these is a strong password?", optionA: "123456", optionB: "password", optionC: "Chai3Barish!Kitab", optionD: "Your own name", correctOption: "C", marks: 1 },
      { questionText: "Who should you tell your OTP to?", optionA: "The bank", optionB: "A friend", optionC: "Nobody", optionD: "Whoever calls you", correctOption: "C", marks: 1 },
      { questionText: "Which button do you press in Gmail to write a new email?", optionA: "Compose", optionB: "Spam", optionC: "Delete", optionD: "Archive", correctOption: "A", marks: 1 },
      { questionText: "What is the shortcut to open the downloads list in a browser?", optionA: "Ctrl + J", optionB: "Ctrl + D", optionC: "Ctrl + T", optionD: "Ctrl + W", correctOption: "A", marks: 1 },
      { questionText: "Where is the free antivirus in Windows?", optionA: "Paint", optionB: "Windows Security", optionC: "Notepad", optionD: "Calculator", correctOption: "B", marks: 1 },
    ],
  },
];

export interface CurriculumResource {
  weekNo: number;
  title: string;
  category: "notes" | "slides" | "practice" | "guide";
  description: string;
  fileUrl: string;
  fileType: string;
  sortOrder: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export const BASIC_COMPUTER_RESOURCES: CurriculumResource[] = [
  ...BASIC_COMPUTER_WEEKS.map((w) => ({
    weekNo: w.weekNo,
    title: `Week ${w.weekNo} Student Notes`,
    category: "notes" as const,
    description: `Key points, daily practice tasks, and weekly assignment guide for Week ${w.weekNo}: ${w.title}.`,
    fileUrl: `/course-materials/basic-computer/notes/Week-${pad2(w.weekNo)}-Notes.pdf`,
    fileType: "PDF",
    sortOrder: w.weekNo * 10 + 1,
  })),
  ...BASIC_COMPUTER_WEEKS.map((w) => ({
    weekNo: w.weekNo,
    title: `Week ${w.weekNo} Lecture Slides`,
    category: "slides" as const,
    description: `Complete visual presentation slides for Week ${w.weekNo}: ${w.title}.`,
    fileUrl: `/course-materials/basic-computer/slides/Week-${pad2(w.weekNo)}-Slides.pdf`,
    fileType: "PDF",
    sortOrder: w.weekNo * 10 + 2,
  })),
  {
    weekNo: 5,
    title: "Keyboard Shortcuts Sheet",
    category: "practice",
    description: "Printable quick-reference sheet of essential Windows, File Explorer, editing, and browser keyboard shortcuts.",
    fileUrl: "/course-materials/basic-computer/practice/Keyboard-Shortcuts-Sheet.pdf",
    fileType: "PDF",
    sortOrder: 53,
  },
  {
    weekNo: 7,
    title: "Messy Folder Practice Pack (20 Mixed Files)",
    category: "practice",
    description: "Download, extract, take a BEFORE photo, organize into Pictures, Documents, Music, and Videos, then upload your AFTER photo for Assignment 7.",
    fileUrl: "/course-materials/basic-computer/practice/Messy-Folder.zip",
    fileType: "ZIP",
    sortOrder: 73,
  },
];

export interface CurriculumAnnouncement {
  title: string;
  body: string;
  isPinned: boolean;
}

export const BASIC_COMPUTER_ANNOUNCEMENTS: CurriculumAnnouncement[] = [
  {
    title: "Welcome to Basic Computer Course — Batch 1 (Weekly Schedule & Routine)",
    isPinned: true,
    body: [
      "Assalam o Alaikum and welcome to Basic Computer Course (Batch 1) at The Century Academy!",
      "",
      "How this 12-week course works:",
      "• 202 short, focused videos (3 to 6 minutes each) — one topic per video so you can learn easily even on your phone.",
      "• Monday to Thursday: New daily videos open on lms.thecenturyacademy.com. Give just 20 minutes a day and practice along.",
      "• Friday: Revision/practice video and weekly assignment briefing.",
      "• By Sunday, 12 midnight: Upload your weekly assignment inside the Assignments section (Weeks 2, 5, 8 & 11 also include a timed 10-question module quiz).",
      "• Saturday: Live Q&A session (check Live Classes for timings).",
      "",
      "If you get stuck anywhere, post your question in the Discussion section right below any video lecture or contact WhatsApp +92 313 8272600.",
    ].join("\n"),
  },
  {
    title: "Grading, Weekly Deadlines & Official Certificate Rules",
    isPinned: true,
    body: [
      "Course Grading Breakdown (100 Marks Total):",
      "• 11 Weekly Assignments (5 marks each) = 55 marks",
      "• 4 Timed Module Quizzes (Weeks 2, 5, 8 & 11 — 10 MCQs, 5 marks each) = 20 marks",
      "• Final Project: Mera Computer Portfolio (Week 12) = 25 marks",
      "",
      "Passing Score & Official Certificate Requirements:",
      "• Pass mark: 60 / 100",
      "• Certificate criteria: Complete at least 90% of video lectures, attempt all 4 quizzes, and submit the Final Project.",
      "• Note for Weeks 1–8: Submit clear mobile photos of your work (computer screenshots are taught in Week 9).",
      "• Once verified by The Century Academy, your signed Course Completion Certificate unlocks inside your Certificates tab for PNG/PDF download.",
    ].join("\n"),
  },
  {
    title: "Weekly PDF Notes, Slides & Practice Files Available in Resources",
    isPinned: false,
    body: [
      "All student study materials for your unlocked weeks are ready inside the Resources section of your LMS:",
      "• Weekly Student Notes (PDF) — key points, daily tasks, and assignment instructions.",
      "• Weekly Lecture Slides (PDF) — visual slides matching every video.",
      "• Week 5 Practice File: Printable Keyboard Shortcuts Sheet (PDF).",
      "• Week 7 Practice File: Messy Folder Practice Pack (ZIP with 20 mixed files for Assignment 7).",
      "",
      "Tip: Each week's PDF notes also appear right below every video lecture for quick preview.",
    ].join("\n"),
  },
];
