#!/bin/sh
# Раскладывает каталоги хранилищ и стартовую статику (стикеры) в /data, затем запускает сервис.
set -e
for d in static_files/user_pics static_files/chat_pics static_files/project_pics static_files/thumb \
         secure_files/task_files secure_files/task_thumbs secure_files/import_files \
         secure_files/meeting_files secure_files/meeting_thumbs secure_files/chat_files secure_files/chat_thumbs \
         secure_files/project_files secure_files/project_thumbs secure_files/document_thumbs \
         secure_files/document_context_files secure_files/document_files \
         generated_images generated_images_reuse docker/livekit/recordings docker/livekit/recordings_mixed; do
  mkdir -p "/data/$d" 2>/dev/null || true
done
# Стикеры и прочая статика из репозитория — только если ещё не скопированы.
if [ -d /app/seed/static_files ] && [ ! -e /data/static_files/.seeded ]; then
  cp -rn /app/seed/static_files/. /data/static_files/ 2>/dev/null || true
  touch /data/static_files/.seeded 2>/dev/null || true
fi
exec "$@"
