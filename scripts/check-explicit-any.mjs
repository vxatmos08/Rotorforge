import { resolve } from 'node:path';
import ts from 'typescript';

const configPath = resolve('tsconfig.json');
const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
const { fileNames } = ts.parseJsonConfigFileContent(config, ts.sys, process.cwd());

for (const fileName of fileNames) {
  const source = ts.createSourceFile(fileName, ts.sys.readFile(fileName) ?? '', ts.ScriptTarget.Latest, true);

  function check(node) {
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
      console.error(`${fileName}:${line + 1}:${character + 1} Explicit any bypasses type checking.`);
      process.exitCode = 1;
    }
    ts.forEachChild(node, check);
  }

  check(source);
}
