FROM postgres:17-alpine3.23

RUN apk add --no-cache pgbackrest
COPY entrypoint.sh /usr/local/bin/rvce-postgres
ENTRYPOINT ["rvce-postgres"]
CMD ["postgres"]
