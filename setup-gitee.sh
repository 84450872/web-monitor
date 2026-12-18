#!/usr/bin/env bash
# Gitee 一键配置：设置远程仓库地址 + 生成 update.json + 提交
# 用法：bash setup-gitee.sh 你的Gitee用户名

set -e
cd "$(dirname "$0")"

USERNAME="${1:-}"
if [ -z "$USERNAME" ]; then
  echo "用法: bash setup-gitee.sh 你的Gitee用户名"
  echo "例如: bash setup-gitee.sh zhangsan"
  exit 1
fi

REPO="web-monitor"
REMOTE="https://gitee.com/${USERNAME}/${REPO}.git"

# 1. 配置远程仓库
if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REMOTE"
  echo "[1/3] 已更新远程仓库地址 -> $REMOTE"
else
  git remote add origin "$REMOTE"
  echo "[1/3] 已添加远程仓库地址 -> $REMOTE"
fi

# 2. 生成 update.json（版本号与当前安装包 0.1.0 一致）
cat > update.json <<EOF
{
  "version": "0.1.0",
  "downloadUrl": "https://gitee.com/${USERNAME}/${REPO}/releases/download/v0.1.0/Web%20Monitor%20Setup%200.1.0.exe",
  "notes": "网页监测工具首个版本：网址监测、桌面猫猫、关于与赞助、在线更新。",
  "publishedAt": "2026-12-18"
}
EOF
echo "[2/3] 已生成 update.json"

# 3. 提交
git add update.json
git commit -m "添加 Gitee 在线更新配置" >/dev/null 2>&1 || echo "  (update.json 无变更或已提交)"
echo "[3/3] 已提交 update.json"

echo ""
echo "========== 本地配置完成 =========="
echo "更新地址（填到软件的『在线更新』页）:"
echo "https://gitee.com/${USERNAME}/${REPO}/raw/main/update.json"
echo ""
echo "接下来只需两步："
echo "1) 推送源码:  git push -u origin main"
echo "2) 网页上传到 Gitee 仓库的『发行版』: Web Monitor Setup 0.1.0.exe（tag 用 v0.1.0）"
