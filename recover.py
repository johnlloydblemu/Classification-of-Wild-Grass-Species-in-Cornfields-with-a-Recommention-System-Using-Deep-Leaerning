import json
import re

transcript_path = r'C:\Users\Admin\.gemini\antigravity-ide\brain\d2293046-e14e-4bc0-ba23-25bd0b638a24\.system_generated\logs\transcript_full.jsonl'
file_contents = {}

with open(transcript_path, 'r', encoding='utf-8') as f:
    for line in f:
        try:
            step = json.loads(line)
            content = step.get('content', '')
            if 'The following code has been modified' in content and 'File Path: ' in content:
                path_match = re.search(r'File Path: ile:///[^]+/templates/([a-zA-Z0-9_]+\.html)', content)
                if path_match:
                    filename = path_match.group(1)
                    match = re.search(r'The following code has been modified.*?\n(.*?)\n(?:The above content does NOT show|The above content shows)', content, re.DOTALL)
                    if match:
                        code = match.group(1)
                        clean_code = re.sub(r'^\d+: ', '', code, flags=re.MULTILINE)
                        if len(clean_code) > 10:
                            if filename not in file_contents or len(clean_code) >= len(file_contents[filename]):
                                file_contents[filename] = clean_code
        except Exception as e:
            pass

for filename, content in file_contents.items():
    with open('templates/' + filename, 'w', encoding='utf-8') as out_f:
        out_f.write(content)
    print(f'Recovered {filename}')
