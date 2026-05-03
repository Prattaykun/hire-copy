import os
import re

TARGET_DIR = r"d:\projects\hiringassistant-ai\web\frontend\app"

REPLACEMENTS = [
    # Backgrounds
    (r"bg-white dark:bg-gray-900", "bg-card"),
    (r"bg-white dark:bg-gray-800", "bg-card"),
    (r"bg-white", "bg-background"),
    
    # Texts
    (r"text-gray-900 dark:text-white", "text-foreground"),
    (r"text-gray-900 dark:text-gray-100", "text-foreground"),
    (r"text-gray-900", "text-foreground"),
    (r"text-gray-500 dark:text-gray-400", "text-muted-foreground"),
    (r"text-gray-500", "text-muted-foreground"),
    
    # Borders
    (r"border-gray-200 dark:border-gray-800", "border-border"),
    (r"border-gray-200 dark:border-gray-700", "border-border"),
    (r"border-gray-200", "border-border"),
    (r"border-gray-100 dark:border-gray-800", "border-border"),
    (r"border-gray-300 dark:border-gray-700", "border-input"),
    
    # Accents
    (r"bg-blue-50 dark:bg-blue-900/20", "bg-primary/10"),
    (r"text-blue-600 dark:text-blue-400", "text-primary"),
    (r"hover:text-blue-600 dark:hover:text-blue-400", "hover:text-primary"),
]

def process_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    new_content = content
    for old_pattern, new_pattern in REPLACEMENTS:
        new_content = re.sub(old_pattern, new_pattern, new_content)

    if content != new_content:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f"Updated: {filepath}")

def main():
    for root, _, files in os.walk(TARGET_DIR):
        for file in files:
            if file.endswith(".tsx") or file.endswith(".ts"):
                process_file(os.path.join(root, file))

if __name__ == "__main__":
    main()
