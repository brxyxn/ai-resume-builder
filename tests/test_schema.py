def test_create_table(table):
    assert table.key_schema == [
        {"AttributeName": "pk", "KeyType": "HASH"},
        {"AttributeName": "sk", "KeyType": "RANGE"},
    ]
    assert {a["AttributeType"] for a in table.attribute_definitions} == {"S"}
    for key in ["ReadCapacityUnits", "WriteCapacityUnits"]:
        assert table.provisioned_throughput[key] == 10
