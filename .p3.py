repo = "/home/lilyco/文档/deepseek-harness/default-workspace/lyco开发/dsh-local-models"
p = repo + '/install.sh'
s = open(p, encoding='utf-8').read()
old = '''find_profile() {
  if [ -n "$PROFILE_DIR" ]; then printf "%s" "$PROFILE_DIR"; return 0; fi
  local dir
  for dir in "$DSH_HOME/profiles/web" "$DSH_HOME/profiles/default"; do
    if [ -f "$dir/package.json" ]; then printf "%s" "$dir"; return 0; fi
  done
  # 其它 profile：取第一个带 package.json 的
  dir=$(find "$DSH_HOME/profiles" -maxdepth 2 -name package.json 2>/dev/null | head -1 || true)
  if [ -n "$dir" ]; then dirname "$dir"; return 0; fi
  return 1
}'''
new = '''# 挑 profile：显式指定 > 已经装过本插件的（就地升级）> desktop > web > default > 第一个。
# desktop 排在 web 前面，因为桌面版读写的是 profiles/desktop：装错 profile 的表现是
# 「装完了但侧栏没有本地模型」，比装不上更难排查。
find_profile() {
  if [ -n "$PROFILE_DIR" ]; then printf "%s" "$PROFILE_DIR"; return 0; fi
  local dir profiles
  profiles=$(find "$DSH_HOME/profiles" -maxdepth 2 -name package.json 2>/dev/null || true)
  [ -n "$profiles" ] || return 1
  for dir in $profiles; do
    if grep -q "\"$PLUGIN_NAME\"" "$dir" 2>/dev/null; then dirname "$dir"; return 0; fi
  done
  for dir in "$DSH_HOME/profiles/desktop" "$DSH_HOME/profiles/web" "$DSH_HOME/profiles/default"; do
    if [ -f "$dir/package.json" ]; then printf "%s" "$dir"; return 0; fi
  done
  dirname "$(printf "%s\\n" "$profiles" | head -1)"
}'''
assert old in s
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf-8').write(s)
print('ok')