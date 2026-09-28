import glob, re
for f in glob.glob('templates/admin*.html'):
    with open(f, 'r', encoding='utf-8') as file:
        content = file.read()
    new_content = re.sub(r'src="/assets/farmer-placeholder\.jpg"', 'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="', content)
    with open(f, 'w', encoding='utf-8') as file:
        file.write(new_content)
print("Replaced in all templates.")
