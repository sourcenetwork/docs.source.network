---
title: Indexes
description: The `@index` directive allows you to create indexes on selected properties to speed up data lookup.
toc_max_heading_level: 4
---

Indexes allow queries to quickly locate data without having to look through each document in a collection.

By default, every collection has an index on the `_docID` property and on `@primary` [relationship fields](schema/collections.md#relationships).
The `@index` directive allows you to set up further indexes on selected properties, either when creating a collection or on a collection that already exists.

DefraDB supports two types of indexes:
- [Ordered indexes](#ordered-indexes) &ndash; Faster search for one or more document fields.
- [Vector indexes](#vector-indexes) &ndash; Similarity queries for vector embeddings.

## Ordered indexes {/* #ordered-indexes */}

### Syntax {/* #ordered-syntax */}

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>
    You can create an index with the CLI command [`defradb client index new`](/references/cli/defradb_client_index_new.md). The collection must already exist.
    
    ```shell title='Create index on field "title" of collection "Book"'
    defradb client index new 
      --collection <collName> --fields <fieldNames>
      [--unique --name <indexName>]
    ```

    - `--collection` &ndash; Collection name.
    - `--fields` &ndash; A comma-separated list of collection field names, optionally with the sorting direction (default to `ASC`), for example `title:ASC,plot:DESC`.
    - `--unique` (optional) &ndash; Whether to enforce uniqueness.
    - `--name` (optional) &ndash; Index name.

  </TabItem>
  <TabItem value="http" label="HTTP API">
    You can create an index by submitting a `POST` request to the HTTP endpoint [`/collections/<name>/indexes`](/defradb/references/http/api/new-index/). The collection must already exist.
    
    The body takes a JSON object of the form:

    ```json
    {
      "Fields": [
        {
          "Descending": Bool,
          "Name": String  // Required
        }
      ],
      "Name": String,
      "Unique": Bool
    }
    ```

    - `Fields` &ndash; List of collection fields to index.
        - `Name` &ndash; Field name.
        - `Descending` (optional) &ndash; Order of the entries in the index (`true` -> DESC, `false` -> ASC).
    - `Name` (optional) &ndash; Index name.
    - `Unique` (optional) &ndash; Whether to enforce uniqueness.
  </TabItem>
  <TabItem value="graphql" label="GraphQL">
    You can create an index when creating a collection using the `@index` directive, either on the collection itself or on specific fields.

    ```graphql title="Syntax &ndash; Ordered @index directive" test-skip
    @index(ordered: {
      name: String,
      unique: Boolean,
      direction: ORDERING,
      includes: [{ field: String, direction: ORDERING }]
    })
    ```
    - `name` &ndash; Index name.  
    Default: concatenation of _collection name, field names, direction_.
    - `unique` &ndash; Enforce uniqueness constraint (i.e. no two documents can have the same value for the given fields).  
    Default: `false`.
    - `direction` &ndash; Order direction. This affects the default sorting of results when querying documents.  
    Valid values: `ASC` or `DESC`.  
    Default: `ASC`.
    - `includes` &ndash; List of fields the index is created on (not required when the directive is used on a field).

    :::tip
    The syntax `@index(kind: ordered)` is a shorthand for creating an ordered index with the default values.
    :::
  </TabItem>
</Tabs>

### Examples {/* #ordered-examples */}

An index on a specific field speeds up lookup queries involving that field.

#### Index single fields {/* #single */}

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>    
    ```shell title='Index the "title" property on collection "Book" using default values'
    defradb client index new --collection Book --fields title
    ```
  </TabItem>
  <TabItem value="http" label="HTTP API">
    ```http title='Index the "title" property on collection "Book" using default values'
    POST http://localhost:9181/api/v1/collections/Book/indexes HTTP/2
    accept: application/json
    content-type: application/json

    {
      "Fields": [
        {
          "Name": "title"
        }
      ]
    }
    ```
  </TabItem>
  <TabItem value="graphql" label="GraphQL">
    ```graphql title='Index the "title" property on collection "Book" using default values' test-setup-collection
    type Book {
      # highlight-next-line
      title: String @index
    }
    ```

    ```graphql title='Index multiple properties, individually, overriding defaults for "name"' test-setup-collection
    type Book {
      # highlight-next-line
      title: String @index(name: "book_title")
      # highlight-next-line
      plot: String @index(name: "book_plot")
    }
    ```

    ```graphql title="Index a relationship property" test-setup-collection
    type Book {
        title: String
        # highlight-next-line
        author: Person @primary @index
    }

    type Person {
        name: String
        books: [Book]
    }
    ```
  </TabItem>
</Tabs>

#### Unique indexes {/* #unique */}

An indexed unique field ensures that no two documents have the same value for one field. Multiple documents can have the `null` value for a unique field.

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>    
    ```shell title='Index the title property and enforce value uniqueness'
    defradb client index new --collection Book --fields title --unique
    ```
  </TabItem>
  <TabItem value="http" label="HTTP API">
    ```http title='Index the title property and enforce value uniqueness'
    POST http://localhost:9181/api/v1/collections/Book/indexes HTTP/2
    accept: application/json
    content-type: application/json

    {
      "Fields": [
        {
          "Name": "title"
        }
      ],
      "Unique": true
    }
    ```
  </TabItem>
  <TabItem value="graphql" label="GraphQL">
    ```graphql title="Index the title property and enforce value uniqueness" test-setup-collection
    type Book {
    # highlight-next-line
      title: String @index(ordered: {unique: true})
    }
    ```
  </TabItem>
</Tabs>

:::note
Unique indexes are used under the hood to enforce [one-to-one relationships](collections.md#relationships-one-to-one). The index must not be dropped, or the 1:1 nature of the relationship will not be fulfilled anymore.
:::

#### Index multiple fields (composite) {/* #composite */}

A composite index includes more than one field. The order of fields defines the _structure_ of the index. For example, an index defined on fields `genre` and `author` gives no performance benefit to queries filtering only on `author`. Think of a composite index storing references to documents in a hierarchical structure defined by its order:

```text
Fiction/David Foster Wallace/docID1
Fiction/David Foster Wallace/docID2
Fiction/George Orwell/docID3
Fiction/George Orwell/docID4
Physics/Richard Feynman/docID5
...
```

Although there is a partial benefit to queries filtering only on `genre`, there is no benefit if a query skips fields.

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>    
    ```shell title='Index for (genre, author)'
    defradb client index new --collection Book --fields genre,author
    ```
  </TabItem>
  <TabItem value="http" label="HTTP API">
    ```http title='Index for (genre, author)'
    POST http://localhost:9181/api/v1/collections/Book/indexes HTTP/2
    accept: application/json
    content-type: application/json

    {
      "Fields": [
        {
          "Name": "genre"
        },
        {
          "Name": "author"
        }
      ]
    }
    ```
  </TabItem>
  <TabItem value="graphql" label="GraphQL">
    ```graphql title="Index for (genre, author)" test-setup-collection
    # highlight-start
    type Book @index(ordered: {
      includes: [{ field: "genre" }, { field: "author" }]
    }) {
    # highlight-end
      genre: String
      author: String
    }
    ```
  </TabItem>
</Tabs>

#### JSON fields {/* #json-fields */}

If a `JSON` field is indexed, queries can traverse the JSON structure and filter by its inner properties. See [Filter documents -> JSON fields](/dql/filter.md#json-fields).

Scalar types (ex. integers) are normalized to DefraDB types (ex. int64).

## Vector indexes {/* #vector-indexes */}

Vector indexes speed up [similarity queries](/dql/similarity.md). You can create vector indexes on fields of type `[Float32!]`. Pairing a vector index with [the `@embedding` directive](embeddings.md) is possible but not required: the index works even if you manually manage the generation of embeddings.

### Algorithms {/* #vector-algorithms */}

DefraDB supports several algorithms for approximate nearest neighbor search: Hierarchical Navigable Small World (HNSW), Inverted File Index (IVF), Inverted File Index with Product Quantization (IVFPQ), Satellite System Graph (SSG), and DiskANN. Their configuration settings and defaults are listed below.

<Tabs groupId="vector-index-algorithms">
  <TabItem value="DiskANN" label="DiskANN">
  ```
    R: Int,
    lBuild: Int,
    lSearch: Int,
    alphaPercent: Int,
    m: Int,
    sampleBytes: Int
  ```
  - `R` &ndash; Maximum out-degree of a node. Default: 64.
  - `lBuild` &ndash; Candidate-list size while inserting. Default: 100.
  - `lSearch` &ndash; Candidate-list size while searching. Default: 100.
  - `alphaPercent` &ndash; Pruning slack in hundredths; must be at least 100. Default: 120.
  - `m` &ndash; Subquantizers (and therefore bytes) per code. `0` derives it from the vector width. Default: 0.
  - `sampleBytes` &ndash; Cap on the resident training sample. Default: 2^27.

  :::note
  DiskANN supports only the cosine metric.
  :::
  </TabItem>
  <TabItem value="HNSW" label="HNSW" default>
  ```
    metric: Enum,
    M: Int,
    efConstruction: Int,
    efSearch: Int
  ```
  - `metric` &ndash; Metric to calculate vector distances.  
  Possible values: `COSINE` (default), `EUCLIDEAN`, `DOT`.
  - `M` &ndash; Maximum number of connections per node. Higher values improve graph quality (recall) at the cost of memory and build time. Default: 16.
  - `efConstruction` &ndash; Build-time exploration factor. Higher values improve graph quality (recall) at the cost of build time. Default: 128.
  - `efSearch` &ndash; Query-time exploration factor. Higher values improve graph quality (recall) at the cost of query latency; can be overridden per query. Default: 64.
  </TabItem>
  <TabItem value="IVF" label="IVF">
  ```
    NList: Int,
    NProbe: Int,
    sampleBytes: Int
  ```
  - `NList` &ndash; Coarse centroids, and therefore inverted lists. `0` means derive from the corpus. Default: 0.
  - `NProbe` &ndash; Lists probed per query. Default: 8.
  - `SampleBytes` &ndash; Cap on the resident training sample. Default: 2^27.

  :::note
  IVF supports only the cosine metric.
  :::
  </TabItem>
  <TabItem value="IVFPQ" label="IVFPQ">
  ```
    NList: Int,
    NProbe: Int,
    M: Int,
    sampleBytes: Int
  ```
  - `NList` &ndash; Coarse centroids, and therefore inverted lists. `0` means derive from the corpus. Default: 0.
  - `NProbe` &ndash; Lists probed per query. Default: 0.
  - `m` &ndash; Subquantizers (and therefore bytes) per code. `0` derives it from the vector width. Default: 0.
  - `SampleBytes` &ndash; Cap on the resident training sample. Default: 2^27.

  :::note
  IVFPQ supports only the cosine metric.
  :::
  </TabItem>
  <TabItem value="SSG" label="SSG">
  ```
    metric: Enum,
    R: Int,
    angle: Int,
    pool: Int
  ```
  - `metric` &ndash; Metric to calculate vector distances.  
  Possible values: `COSINE` (default), `EUCLIDEAN`, `DOT`.
  - `R` &ndash; Maximum edges kept per node. Default: 50.
  - `angle` &ndash; Minimum angle between two kept edges, in degrees. Default: 60.
  - `lSearch` &ndash; Candidate-list size while searching. Default: 100.
  - `pool` &ndash; Candidate pool size during search. Default: 100.
  </TabItem>
</Tabs>

### Syntax {/* #vector-syntax */}

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>
    You can create an index with the CLI command [`defradb client index new`](/references/cli/defradb_client_index_new.md). The collection must already exist.

    ```shell title='Create index on field "title" of collection "Book"'
    defradb client index new
      --collection <collName> --fields <fieldNames>
      [--unique --name <indexName>]
    ```

    - `--collection` &ndash; Collection name.
    - `--fields` &ndash; A comma-separated list of collection field names, optionally with the sorting direction (default to `ASC`), for example `title:ASC,plot:DESC`.
    - `--unique` (optional) &ndash; Whether to enforce uniqueness.
    - `--name` (optional) &ndash; Index name.

  </TabItem>
  <TabItem value="http" label="HTTP API">
    You can create a vector index by submitting a `POST` request to the HTTP endpoint [`/collections/<name>/indexes`](/defradb/references/http/api/new-index/). The collection must already exist.

    The body takes a JSON object of the form:

    ```json
    {
      "Fields": [
        {
          "Name": String  // Required
        }
      ],
      "Name": String,
    }
    ```

    - `Fields` &ndash; List of collection fields to index.
      - `Name` &ndash; Field name.
    - `Name` (optional) &ndash; Index name.
  </TabItem>
  <TabItem value="graphql" label="GraphQL">
    You can create a vector index on a field when creating a collection using the `@index` directive.

   ```graphql title="Syntax &ndash; Vector @index directive" test-skip
    @index(vector: {
      dimensions: Int!,
      name: String,
      alg: Enum,
      maintenance: Enum,
      diskann: Object,
      hnsw: Object,
      ifv: Object,
      ifvpq: Object,
      ssg: Object
    })
    ```
    - `dimensions` &ndash; Number of vector entries.
    - `name` &ndash; Index name.  
    Default: concatenation of _collection name, field name_.
    - `alg` &ndash; Algorithm backing the vector index.  
    Possible values: `hnsw` (default).
    - `maintenance` &ndash; When to apply index changes: `SYNC` (default) applies changes during the documents write transaction; `DEFERRED` records changes in a pending list and delegates the index writing to a later background operation (index searches write the pending list, so committed writes are searchable right away).
    - `diskann` &ndash; Configuration map for algorithm DiskANN (see [Algorithms](#vector-algorithms)).
    - `hnsw` &ndash; Configuration map for algorithm HNSW (see [Algorithms](#vector-algorithms)).
    - `ivf` &ndash; Configuration map for algorithm IVF (see [Algorithms](#vector-algorithms)).
    - `ivfpq` &ndash; Configuration map for algorithm IVFPQ (see [Algorithms](#vector-algorithms)).
    - `ssg` &ndash; Configuration map for algorithm SSG (see [Algorithms](#vector-algorithms)).
  </TabItem>
</Tabs>

### Examples {/* #vector-examples */}

```graphql title="Create a vector index on book title and plot" test-setup-collection
type Book {
  title: String!
  plot: String
  about_v: [Float32!] @index(vector: {
    dimensions: 768,
    maintenance: DEFERRED,
    hnsw: { metric: COSINE }
  })
}
```

## Index operations

### Show indexes

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>
    Display available indexes with the CLI command [`defradb client index list`](/references/cli/defradb_client_index_list.md). You can restrict the list to a specific collection with the optional flag `--collection <name>`.

    ```shell title='List indexes for collection "Book"'
    defradb client index list --collection Book
    ```
  </TabItem>
  <TabItem value="http" label="HTTP API">
    Display all available indexes by submitting a `GET` request to the HTTP endpoint [`/collections/indexes`](/defradb/references/http/api/list-all-indexes/).

    ```http title='List all indexes'
    POST http://localhost:9181/api/v1/collections/indexes HTTP/2
    accept: application/json
    content-type: text/plain
    ```

    To restrict the list to a specific collection, submit a `GET` request to the HTTP endpoint [`/collections/<name>/indexes`](/defradb/references/http/api/list-indexes/).

    ```http title='List indexes for collection "Book"'
    POST http://localhost:9181/api/v1/collections/Book/indexes HTTP/2
    accept: application/json
    content-type: text/plain
    ```
  </TabItem>
</Tabs>

### Delete indexes

<Tabs groupId="defra">
  <TabItem value="cli" label="CLI" default>
    Delete an index with the CLI command [`defradb client index delete`](/references/cli/defradb_client_index_delete.md).

    ```shell title='Delete index "book_plot" from collection "Book"'
    defradb client index delete --name book_plot --collection Book
    ```
  </TabItem>
  <TabItem value="http" label="HTTP API">
    Delete an index by submitting a `DELETE` request to the HTTP endpoint [`/collections/<name>/indexes/<index>`](/defradb/references/http/api/delete-index/).

    ```http title='Delete index "book_plot" from collection "Book"'
    DELETE http://localhost:9181/api/v1/collections/Book/indexes/book_plot HTTP/2
    accept: application/json
    content-type: text/plain
    ```
  </TabItem>
</Tabs>

## Performance considerations {/* #performance */}

More indexes is not better. The right indexes is better.

An index can improve read performance, but it _will_ decrease write performance, because every document update/create must also update the relevant indexes.

- Create indexes based on your query patterns. If you are tempted to index every field, remember that there's no free lunch and that the overhead (in storage and write speed) likely outweighs the benefit.
- Use unique indexes only when necessary. Because they require extra validation, their performance impact is more significant.
